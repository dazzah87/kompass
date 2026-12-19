// API: Vorlesen mit Eva vom Server (server/addons/tts/tts.ts) – Ton mit Teilabruf (Range), den Safari für Audio braucht.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Hono } from 'hono';
import type { Env } from '../../../auth.ts';
import { DATA_DIR } from '../../../store.ts';
import { createTts, parseRange, TtsError, type Tts } from '../tts.ts';
import { piperEngine } from '../ttsEngines.ts';
import { f, query } from '../../../validate.ts';

let tts: Tts | null = null;
/** Eva (Piper in .piper/ neben dem Code); fertige Sätze bei den Daten */
function getTts() {
  if (tts) return tts;
  const piper = piperEngine(resolve('.piper'));
  return (tts = createTts({ cacheDir: join(DATA_DIR, 'tts-cache'), engines: () => [piper] }));
}
/** Nur für Tests: andere Stimmen/anderer Zwischenspeicher (null = wieder wie im Betrieb) */
export const setTts = (t: Tts | null) => {
  tts = t;
};

const STATUS = { bad: 400, off: 503, busy: 503, failed: 502 } as const;

/** Neue Sätze je Login: höchstens NEW_LIMIT in NEW_WINDOW_MS (fertige zählen nicht) – eine Schleife mit immer neuen
 *  Texten hielte sonst Piper dauernd beschäftigt und verdrängte die gespeicherten Sätze */
export const NEW_LIMIT = 30;
const NEW_WINDOW_MS = 10 * 60_000;
const fresh = new Map<string, number[]>();
export const resetTtsLimit = () => fresh.clear();
function allowNew(userId: string, now = Date.now()) {
  const recent = (fresh.get(userId) ?? []).filter((t) => now - t < NEW_WINDOW_MS);
  if (recent.length >= NEW_LIMIT) {
    fresh.set(userId, recent);
    return false;
  }
  recent.push(now);
  fresh.set(userId, recent);
  return true;
}

export const ttsRoutes = new Hono<Env>()
  /** Gibt es eine Stimme vom Server? Sonst liest die App gleich mit der Gerätestimme (Safari: nur direkt im Tipp) */
  .get('/tts/status', (c) => c.json({ available: getTts().available() }))
  .get('/tts', query({ text: f.string() }), async (c) => {
    const text = c.req.valid('query').text ?? '';
    if (!getTts().has(text) && !allowNew(c.get('user').id)) return c.json({ error: 'Gerade zu viele neue Sätze – gleich wieder' }, 429);
    let a;
    try {
      a = await getTts().audio(text);
    } catch (e) {
      if (!(e instanceof TtsError)) throw e;
      if (e.kind === 'failed') console.error('[vorlesen]', e.message);
      // Fehlertext der Stimme (Pfade, Python-Ausgabe) nur ins Protokoll, nicht an die App
      return c.json({ error: e.kind === 'failed' ? 'Vorlesen klappt gerade nicht' : e.message }, STATUS[e.kind]);
    }
    const data = new Uint8Array(readFileSync(a.file));
    const head = { 'Content-Type': a.type, 'Accept-Ranges': 'bytes' };
    const range = parseRange(c.req.header('Range'), data.length);
    if (range === 'bad') return c.body(null, 416, { ...head, 'Content-Range': `bytes */${data.length}` });
    if (!range) return c.body(data, 200, head);
    const [start, end] = range;
    return c.body(data.subarray(start, end + 1), 206, { ...head, 'Content-Range': `bytes ${start}-${end}/${data.length}` });
  });
