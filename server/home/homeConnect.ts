// Waschmaschine und Trockner über Home Connect: einmal laden, dann den Ereignis-Strom offen halten (zählt als eine
// Anfrage – Home Connect erlaubt 1000 je Tag) und jede Änderung live an die Geräte melden (Thema „home“).
// Quellen: api-docs.home-connect.com (authorization, rate limiting, programs-and-options/auto-counting, events)
import { KEY, applianceKind, applyItems, type Appliance } from '../../shared/home.ts';
import { notify } from '../bus.ts';
import { getDb } from '../store.ts';
import { budget } from './budget.ts';
import { linkOf } from './links.ts';
import { HomeError } from './oauth.ts';
import { homeFetch, homeJson } from './request.ts';
import { parseSse } from './sse.ts';

const API = 'https://api.home-connect.com/api';
const MIN_RETRY = 60_000;
const MAX_RETRY = 30 * 60_000;
const SILENCE_MS = 3 * 60_000; // Home Connect schickt etwa jede Minute ein Lebenszeichen

let devices = new Map<string, Appliance>();
let running: AbortController | null = null;
let retryMs = MIN_RETRY;
let timer: NodeJS.Timeout | null = null;
let lastError: string | null = null;
/** Zugang abgelehnt: erst nach neuem Verbinden wieder versuchen – sonst fragte jeder Abruf der App erneut beim Anbieter an */
let needsReconnect = false;
const hcBudget = budget(800);
const enc = encodeURIComponent;

export const appliances = (): Appliance[] => [...devices.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
export const homeConnectError = () => lastError;
const on = () => getDb().settings.features.home && !!linkOf('homeconnect');

/** Zustand und laufendes Programm eines Geräts (zwei Anfragen; kein Programm ⇒ 404, das ist kein Fehler) */
async function loadOne(a: Appliance): Promise<Appliance> {
  if (!a.connected || !hcBudget.take(2)) return a;
  const status = await homeJson<{ data?: { status?: { key: string; value: unknown }[] } }>('homeconnect', `${API}/homeappliances/${enc(a.id)}/status`);
  const program = await homeJson<{ data?: { options?: { key: string; value: unknown }[] } }>('homeconnect', `${API}/homeappliances/${enc(a.id)}/programs/active`)
    .catch((e: unknown) => { if (e instanceof HomeError && e.status === 404) return { data: undefined }; throw e; });
  return applyItems(applyItems(a, status.data?.status ?? [], Date.now()), program.data?.options ?? [], Date.now());
}

async function loadAll() {
  if (!hcBudget.take(1)) throw new HomeError('Für heute genug abgefragt – morgen geht es weiter', 429);
  const r = await homeJson<{ data?: { homeappliances?: { haId?: string; name?: string; type?: string; connected?: boolean }[] } }>('homeconnect', `${API}/homeappliances`);
  const next = new Map<string, Appliance>();
  for (const h of r.data?.homeappliances ?? []) {
    const kind = applianceKind(h.type);
    if (!kind || typeof h.haId !== 'string') continue;
    const old = devices.get(h.haId);
    const base: Appliance = { id: h.haId, name: h.name || (kind === 'dryer' ? 'Trockner' : 'Waschmaschine'), kind, connected: h.connected === true, state: old?.state ?? 'off', left: null, progress: null, at: Date.now() };
    next.set(h.haId, await loadOne(base));
  }
  devices = next;
  notify('home');
}

/** Eine Nachricht des Ereignis-Stroms anwenden */
async function onMessage(event: string, data: string, haId: string) {
  const a = devices.get(haId);
  if (event === 'PAIRED' || event === 'DEPAIRED') return loadAll();
  if (!a) return;
  if (event === 'CONNECTED' || event === 'DISCONNECTED') {
    devices.set(haId, event === 'CONNECTED' ? await loadOne({ ...a, connected: true }) : { ...a, connected: false });
  } else if (event === 'STATUS' || event === 'EVENT' || event === 'NOTIFY') {
    const items = (JSON.parse(data || '{}') as { items?: { key?: unknown; value?: unknown }[] }).items ?? [];
    const relevant = items.filter((i) => Object.values(KEY).includes(i.key as never));
    if (!relevant.length) return;
    devices.set(haId, applyItems(a, relevant, Date.now()));
  } else return;
  notify('home');
}

async function listen(signal: AbortSignal) {
  if (!hcBudget.take(1)) throw new HomeError('Für heute genug abgefragt – morgen geht es weiter', 429);
  const res = await homeFetch('homeconnect', `${API}/homeappliances/events`, { headers: { Accept: 'text/event-stream' }, signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  let silence = setTimeout(() => reader.cancel(), SILENCE_MS);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      // „Home“ ausgeschaltet oder getrennt: Verbindung zu Home Connect gleich beenden, nicht erst beim nächsten Abriss
      if (!on()) { void reader.cancel(); return; }
      clearTimeout(silence);
      silence = setTimeout(() => reader.cancel(), SILENCE_MS); // still abgerissen ⇒ neu verbinden
      retryMs = MIN_RETRY; // Strom läuft ⇒ nächstes Mal wieder schnell verbinden
      const r = parseSse(rest + value);
      rest = r.rest.slice(-100_000);
      for (const m of r.messages) await onMessage(m.event, m.data, m.id).catch((e: unknown) => console.warn('[home] Ereignis nicht verarbeitet:', (e as Error).message));
    }
  } finally { clearTimeout(silence); }
}

/** Laden und zuhören, bis gestoppt; bei Abbruch später neu (60 s, dann länger bis 30 Min.) */
async function run(ctrl: AbortController) {
  try {
    await loadAll();
    lastError = null;
    await listen(ctrl.signal);
  } catch (e) {
    if (ctrl.signal.aborted) return;
    lastError = e instanceof HomeError ? e.message : 'Home Connect gerade nicht erreichbar';
    console.warn(`[home] Home Connect: ${lastError}`);
    if (e instanceof HomeError && e.reconnect) { needsReconnect = true; stopHomeConnect(); notify('home'); return; } // erst nach neuem Verbinden
  }
  if (ctrl.signal.aborted || running !== ctrl) return;
  timer = setTimeout(() => { if (running === ctrl && on()) void run(ctrl); else stopHomeConnect(); }, retryMs);
  retryMs = Math.min(MAX_RETRY, retryMs * 2);
}

/** Läuft, wenn „Home“ an und Home Connect verbunden ist (Serverstart, Verbinden, Abruf durch die App) */
export function ensureHomeConnect() {
  if (running || needsReconnect || !on()) return;
  running = new AbortController();
  void run(running);
}

export function stopHomeConnect() {
  running?.abort();
  running = null;
  if (timer) clearTimeout(timer);
  timer = null;
  retryMs = MIN_RETRY;
}

/** Nach dem Trennen: nichts Altes mehr zeigen */
export function forgetHomeConnect() { stopHomeConnect(); devices = new Map(); lastError = null; needsReconnect = false; }
