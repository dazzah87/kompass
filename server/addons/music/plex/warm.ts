// Plex vorwärmen: Damit „Musik“ beim ersten Öffnen nicht auf Plex warten muss, hält der Kompass-Rechner die Listen der Reiter
// 10 Minuten bereit und holt sie (samt den ersten Covern auf die Platte, coverStore.ts) schon im Hintergrund – beim Start, nach
// dem Verbinden und danach alle 10 Minuten. Fehler hier stören niemanden: dann lädt das Regal wie bisher direkt bei Plex.
import { runJob, startJob } from '../../../schedule.ts';
import type { PlexItem, PlexKind, PlexSort } from '../../../../shared/addons/music/plex.ts';
import type { PlexLink } from '../../../schema.ts';
import { getDb } from '../../../store.ts';
import { browse, cover } from './library.ts';

const LIST_MS = 10 * 60_000;
/** So viele Cover je Reiter vorab – etwa zwei Bildschirme voll */
const WARM_COVERS = 48;
/** Gleichzeitige Cover-Abrufe beim Vorwärmen (Plex nicht überlasten) */
const PARALLEL = 3;

const lists = new Map<string, { link: PlexLink; at: number; items: Promise<PlexItem[]> }>();

/** Liste eines Reiters: aus dem Vorrat (höchstens 10 Min. alt, vom gerade verbundenen Server), sonst neu – gleichzeitige Abrufe teilen sich einen */
export function browseCached(kind: PlexKind, sort: PlexSort = 'title'): Promise<PlexItem[]> {
  const key = `${kind}:${kind === 'album' ? sort : 'title'}`;
  const link = getDb().plex;
  const hit = lists.get(key);
  if (hit && link && hit.link === link && Date.now() - hit.at < LIST_MS) return hit.items;
  const items = browse(kind, sort);
  if (link) lists.set(key, { link, at: Date.now(), items });
  items.catch(() => {
    if (lists.get(key)?.items === items) lists.delete(key);
  }); // Fehler nicht 10 Min. aufheben
  return items;
}

let soon: ReturnType<typeof setTimeout> | null = null;

/** Nach Verbinden/Trennen: Vorrat weg, geplantes Vorwärmen abbrechen */
export function forgetLists(): void {
  lists.clear();
  if (soon) clearTimeout(soon);
  soon = null;
}

/** Kurz nach dem Verbinden vorwärmen (die Antwort ans Gerät wartet nicht darauf) */
export function warmSoon(): void {
  if (soon) clearTimeout(soon);
  soon = setTimeout(() => {
    soon = null;
    void runJob(PLEX_JOB);
  }, 3000);
  soon.unref();
}

async function coversOf(items: PlexItem[]): Promise<void> {
  const keys = items
    .map((i) => i.cover)
    .filter((k): k is string => !!k)
    .slice(0, WARM_COVERS);
  const work = async () => {
    for (let k = keys.shift(); k; k = keys.shift()) await cover(k);
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
}

let running: Promise<void> | null = null;

/** Listen „Alben (Neueste)“ und „Interpreten“ holen, dann ihre ersten Cover – nur, wenn Musik an und Plex verbunden ist.
 *  Wirft bei Fehlern (Protokoll und Zustand übernimmt der Rahmen, server/schedule.ts). */
export function warmPlex(): Promise<void> {
  if (running) return running;
  if (!getDb().plex || !getDb().settings.features.home) return Promise.resolve();
  const started = Date.now();
  running = (async () => {
    try {
      for (const [kind, sort] of [
        ['album', 'new'],
        ['artist', 'title'],
      ] as const) {
        lists.delete(`${kind}:${sort}`); // frisch holen statt den Vorrat zu nehmen
        await coversOf(await browseCached(kind, sort));
      }
      const ms = Date.now() - started;
      if (ms > 5000) console.log(`[plex] vorgewärmt in ${Math.round(ms / 1000)} s`);
    } finally {
      running = null;
    }
  })();
  return running;
}

const PLEX_JOB = { name: 'plex', run: () => warmPlex() };

/** Beim Start (kurz verzögert) und dann alle 10 Minuten */
export function startPlexWarm() {
  return startJob({ ...PLEX_JOB, every: LIST_MS - 30_000, first: 5000 });
}
