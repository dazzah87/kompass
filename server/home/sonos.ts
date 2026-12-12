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
const sonosBudget = budget(15_000); // Sonos erlaubt 20 000 Anfragen je Tag und Nutzer – Abfragen hören vorher auf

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
const optional = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null); // fehlt eins, zeigt der Raum es nur nicht

/** Ein Raum: Gruppe + was läuft + Lautstärke (je Raum zwei Anfragen) */
async function room(g: Group): Promise<SonosRoom> {
  const [meta, vol] = await Promise.all([
    optional(homeJson<Metadata>('sonos', `${API}/groups/${enc(g.id)}/playbackMetadata`)),
    optional(homeJson<Volume>('sonos', `${API}/groups/${enc(g.id)}/groupVolume`)),
  ]);
  const container = meta?.container?.name ?? null;
  const track = meta?.currentItem?.track;
  const station = stationByName(container);
  return {
    id: g.id, name: g.name, state: playState(g.playbackState), stationId: station?.id ?? null,
    title: station?.name ?? container ?? track?.name ?? null,
    subtitle: [track?.name !== container ? track?.name : null, track?.artist?.name].filter(Boolean).join(' · ') || meta?.streamInfo || null,
    volume: typeof vol?.volume === 'number' ? vol.volume : null, fixedVolume: vol?.fixed === true,
  };
}

/** Alle Räume (höchstens 8), kurz zwischengespeichert: mehrere Geräte mit offenem „Home“ fragen Sonos nur einmal */
export async function sonosView(fresh = false): Promise<SonosView> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.view;
  // Budget aufgebraucht: alten Stand nur mit Hinweis zeigen (sonst wirkt er bis Mitternacht wie aktuell)
  if (!sonosBudget.take(1 + 2 * MAX_ROOMS)) return cache ? { ...cache.view, error: 'Für heute genug abgefragt – Anzeige evtl. veraltet' } : { rooms: [], error: 'Für heute genug abgefragt – morgen geht es weiter' };
  const h = await household();
  const r = await homeJson<{ groups?: Group[] }>('sonos', `${API}/households/${enc(h)}/groups`);
  const groups = (r.groups ?? []).filter((g) => typeof g.id === 'string' && typeof g.name === 'string').slice(0, MAX_ROOMS);
  known = new Set(groups.map((g) => g.id));
  const view: SonosView = { rooms: (await Promise.all(groups.map(room))).sort((a, b) => a.name.localeCompare(b.name, 'de')), error: null };
  cache = { at: Date.now(), view };
  return view;
}

/** Nur Räume, die Kompass gerade von Sonos bekommen hat (keine beliebigen Pfade an Sonos) */
export const isKnownRoom = (id: string) => known.has(id);

const post = (path: string, body?: unknown) => homeFetch('sonos', `${API}${path}`, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export type SonosCommand = { action: 'play' } | { action: 'pause' } | { action: 'next' } | { action: 'volume'; volume: number } | { action: 'station'; station: Station };

/** Befehl an einen Raum. „Stopp“ = Pause (Sonos kennt kein Stopp). Sender: neue Wiedergabe-Sitzung + Stream laden. */
export async function sonosCommand(groupId: string, cmd: SonosCommand): Promise<void> {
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
  cache = null; // nächste Abfrage zeigt gleich den neuen Stand
}

/** Nach Trennen: nichts Altes mehr zeigen */
export function forgetSonos() { cache = null; known = new Set(); }
