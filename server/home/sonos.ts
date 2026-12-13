// Sonos über die offizielle Cloud-Schnittstelle (Control API): Räume (Gruppen), was läuft, Lautstärke, Befehle,
// Radio-Stream starten. Der Kompass-Rechner muss dafür nicht im Heimnetz stehen.
// Quellen: docs.sonos.com (discover, playback, groupVolume, playbackMetadata, playbackSession/loadStreamUrl, quotas)
import { playState, stationByName, type SonosRoom, type SonosView, type Station } from '../../shared/home.ts';
import { save } from '../store.ts';
import { linkOf } from './links.ts';
import { HomeError } from './oauth.ts';
import { homeFetch, homeJson } from './request.ts';
import { budget } from './budget.ts';

const API = 'https://api.ws.sonos.com/control/api/v1';
const MAX_ROOMS = 8;
const CACHE_MS = 8_000;

interface Group { id: string; name: string; playbackState?: string }
interface Metadata { container?: { name?: string }; currentItem?: { track?: { name?: string; artist?: { name?: string } } }; streamInfo?: string }
interface Volume { volume?: number; fixed?: boolean }

let cache: { at: number; view: SonosView } | null = null;
let known = new Set<string>();
// Sonos erlaubt 20 000 Anfragen je Tag und Nutzer: Befehle zählen mit; Abfragen hören bei 15 000 auf, damit Bedienen
// danach noch geht. Etwas Abstand zur Grenze bleibt (Sonos zählt evtl. anders, z. B. die Sonos-App).
const sonosBudget = budget(19_000);
const VIEW_LIMIT = 15_000;
let pending: Promise<SonosView> | null = null;
/** Zählt bei jedem Befehl und Trennen hoch: eine Abfrage von vorher speichert ihren Stand dann nicht mehr */
let generation = 0;
let lastError: string | null = null;

async function household(): Promise<string> {
  const link = linkOf('sonos');
  if (!link) throw new HomeError('Nicht verbunden', 409, true);
  if (link.householdId) return link.householdId;
  const r = await homeJson<{ households?: { id?: string }[] }>('sonos', `${API}/households`);
  const id = r.households?.[0]?.id;
  if (!id) throw new HomeError('Kein Sonos-System im Konto gefunden', 404);
  link.householdId = id;
  save();
  return id;
}

const enc = encodeURIComponent;
const optional = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null); // fehlt die Lautstärke, zeigt der Raum sie nur nicht
/** Was läuft: „nicht gefunden“ heißt bei Sonos „nichts geladen“; jeder andere Fehler ⇒ Raum mit Hinweis statt „nichts läuft“ */
const metadata = (p: Promise<Metadata>): Promise<Metadata | Error> =>
  p.catch((e: unknown) => (e instanceof HomeError && e.status === 404 ? {} : e instanceof Error ? e : new Error(String(e))));

/** Ein Raum: Gruppe + was läuft + Lautstärke (je Raum zwei Anfragen) */
async function room(g: Group): Promise<SonosRoom> {
  const [got, vol] = await Promise.all([
    metadata(homeJson<Metadata>('sonos', `${API}/groups/${enc(g.id)}/playbackMetadata`)),
    optional(homeJson<Volume>('sonos', `${API}/groups/${enc(g.id)}/groupVolume`)),
  ]);
  const meta = got instanceof Error ? null : got;
  const container = meta?.container?.name ?? null;
  const track = meta?.currentItem?.track;
  const station = stationByName(container);
  return {
    id: g.id, name: g.name, state: playState(g.playbackState), stationId: station?.id ?? null,
    title: station?.name ?? container ?? track?.name ?? null,
    subtitle: [track?.name !== container ? track?.name : null, track?.artist?.name].filter(Boolean).join(' · ') || meta?.streamInfo || null,
    volume: typeof vol?.volume === 'number' ? vol.volume : null, fixedVolume: vol?.fixed === true,
    ...(got instanceof Error ? { error: 'Was hier läuft, ist gerade nicht abrufbar' } : {}),
  };
}

/** Alle Räume (höchstens 8), kurz zwischengespeichert: mehrere Geräte mit offenem „Home“ fragen Sonos nur einmal –
 *  auch gleichzeitig (eine laufende Abfrage wird geteilt) */
export function sonosView(fresh = false): Promise<SonosView> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.view);
  if (!fresh && pending) return pending;
  const gen = generation;
  const p = load(gen).then((view) => {
    if (gen === generation) { lastError = null; if (!view.error) cache = { at: Date.now(), view }; }
    return view;
  }, (e: unknown) => {
    if (gen === generation) lastError = e instanceof HomeError ? e.message : 'Sonos gerade nicht erreichbar';
    throw e;
  }).finally(() => { if (pending === p) pending = null; });
  pending = p;
  return p;
}

/** Letzter Fehler beim Abfragen (für Einstellungen → Funktionen); null = zuletzt geklappt */
export const sonosError = () => lastError;

async function load(gen: number): Promise<SonosView> {
  // Budget aufgebraucht: alten Stand nur mit Hinweis zeigen (sonst wirkt er bis Mitternacht wie aktuell)
  if (!sonosBudget.take(1 + 2 * MAX_ROOMS, VIEW_LIMIT)) return cache ? { ...cache.view, error: 'Für heute genug abgefragt – Anzeige evtl. veraltet' } : { rooms: [], error: 'Für heute genug abgefragt – morgen geht es weiter' };
  const h = await household();
  const r = await homeJson<{ groups?: Group[] }>('sonos', `${API}/households/${enc(h)}/groups`);
  const groups = (r.groups ?? []).filter((g) => typeof g.id === 'string' && typeof g.name === 'string').slice(0, MAX_ROOMS);
  if (gen === generation) known = new Set(groups.map((g) => g.id));
  return { rooms: (await Promise.all(groups.map(room))).sort((a, b) => a.name.localeCompare(b.name, 'de')), error: null };
}

/** Nur Räume, die Kompass gerade von Sonos bekommen hat (keine beliebigen Pfade an Sonos) */
export const isKnownRoom = (id: string) => known.has(id);

const post = (path: string, body?: unknown) => homeFetch('sonos', `${API}${path}`, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export type SonosCommand = { action: 'play' } | { action: 'pause' } | { action: 'next' } | { action: 'volume'; volume: number } | { action: 'station'; station: Station };

/** Befehl an einen Raum. „Stopp“ = Pause (Sonos kennt kein Stopp). Sender: neue Wiedergabe-Sitzung + Stream laden. */
export async function sonosCommand(groupId: string, cmd: SonosCommand): Promise<void> {
  if (!sonosBudget.take(cmd.action === 'station' ? 2 : 1)) throw new HomeError('Für heute genug an Sonos geschickt – morgen geht es weiter', 429);
  const g = `/groups/${enc(groupId)}`;
  if (cmd.action === 'play') await post(`${g}/playback/play`);
  else if (cmd.action === 'pause') await post(`${g}/playback/pause`);
  else if (cmd.action === 'next') await post(`${g}/playback/skipToNextTrack`); // nur Musik – im Radio-Stream springt die App zum nächsten Sender
  else if (cmd.action === 'volume') await post(`${g}/groupVolume`, { volume: Math.max(0, Math.min(100, Math.round(cmd.volume))) });
  else {
    const s = (await (await post(`${g}/playbackSession`, { appId: 'de.kompass.home', appContext: 'radio' })).json().catch(() => ({}))) as { sessionId?: string };
    if (!s.sessionId) throw new HomeError('Sonos hat die Wiedergabe nicht gestartet', 502);
    await post(`/playbackSessions/${enc(s.sessionId)}/playbackSession/loadStreamUrl`, { streamUrl: cmd.station.stream, playOnCompletion: true, stationMetadata: { name: cmd.station.name } });
  }
  cache = null; pending = null; generation++; // nächste Abfrage zeigt gleich den neuen Stand (keine laufende von vorher)
}

/** Nach Trennen: nichts Altes mehr zeigen */
export function forgetSonos() { cache = null; pending = null; generation++; lastError = null; known = new Set(); }
