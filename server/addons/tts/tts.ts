// Vorlesen mit Eva vom Server (für „Mein Tag“): fertige Sätze als Ton-Datei. Die Stimmen (server/addons/tts/ttsEngines.ts, heute
// nur Eva über Piper) werden der Reihe nach probiert. Klappt keine, antwortet die API mit
// Fehler und die App liest mit der Gerätestimme (src/addons/tts/speak.ts). Fertige Sätze liegen in <DATA_DIR>/tts-cache –
// wiederkehrende Sätze („Super gemacht!“) kommen sofort. Immer nur ein Satz zur Zeit wird erzeugt (schont die Seedbox).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import type { Engine } from './ttsEngines.ts';
import { messageOf } from '../../errorKind.ts';

/** Längster Text (Zeichen) – „Mein Tag“ vorlesen bleibt weit darunter */
export const MAX_TEXT = 600;
/** So viele fertige Sätze bleiben liegen (je etwa 50–300 KB); ältere zuerst weg */
export const CACHE_MAX = 400;
/** So viele Anfragen dürfen warten, sonst „gerade beschäftigt“ */
export const MAX_WAITING = 6;

export type TtsErrorKind = 'bad' | 'off' | 'busy' | 'failed';
export class TtsError extends Error {
  readonly kind: TtsErrorKind;
  constructor(kind: TtsErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

/** Steuerzeichen raus, Leerraum zusammen – gleicher Satz ⇒ gleiche Datei im Zwischenspeicher */
export const cleanText = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** „Range: bytes=a-b“ (Safari fragt Ton stückweise ab) ⇒ [start, ende] · null = ganze Datei · 'bad' = passt nicht */
export function parseRange(header: string | undefined, size: number): [number, number] | null | 'bad' {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return 'bad';
  let start: number;
  let end: number;
  if (m[1] === '') {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } // „die letzten N Bytes“
  else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  return start > end || start >= size ? 'bad' : [start, end];
}

export type Audio = { file: string; type: 'audio/wav' | 'audio/mpeg' };
export type Tts = {
  available: () => boolean;
  /** Liegt der Satz schon fertig da? (dann zählt er nicht gegen die Grenze je Login) */
  has: (text: string) => boolean;
  audio: (text: string) => Promise<Audio>;
};

/** engines() = Stimmen in der Reihenfolge, in der sie probiert werden (hängt von den Einstellungen ab) */
export function createTts({ cacheDir, engines }: { cacheDir: string; engines: () => Engine[] }): Tts {
  const inflight = new Map<string, Promise<Audio>>();
  let chain: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  const ready = () => engines().filter((e) => e.ready());
  const target = (e: Engine, text: string): Audio => ({
    file: join(cacheDir, `${createHash('sha256').update(`${e.id}|${text}`).digest('hex')}.${e.ext}`),
    type: e.ext === 'mp3' ? 'audio/mpeg' : 'audio/wav',
  });
  const cached = (a: Audio) => {
    if (!existsSync(a.file)) return false;
    const now = new Date();
    try {
      utimesSync(a.file, now, now);
    } catch {
      /* nur für die Reihenfolge beim Aufräumen */
    }
    return true;
  };

  const prune = () => {
    const all = readdirSync(cacheDir);
    // Reste abgebrochener Läufe (Absturz, Neustart) nach einer Stunde weg
    for (const f of all.filter((n) => n.endsWith('.tmp')))
      if (Date.now() - statSync(join(cacheDir, f)).mtimeMs > 3_600_000) rmSync(join(cacheDir, f), { force: true });
    const files = all.filter((f) => /\.(wav|mp3)$/.test(f));
    if (files.length <= CACHE_MAX) return;
    const aged = files.map((f) => ({ f, t: statSync(join(cacheDir, f)).mtimeMs })).sort((a, b) => a.t - b.t);
    for (const { f } of aged.slice(0, files.length - CACHE_MAX)) rmSync(join(cacheDir, f), { force: true });
  };

  /** Stimmen der Reihe nach; die erste, die klappt, landet im Zwischenspeicher */
  const run = async (text: string, list: Engine[]): Promise<Audio> => {
    mkdirSync(cacheDir, { recursive: true, mode: 0o700 });
    const why: string[] = [];
    for (const e of list) {
      const a = target(e, text);
      if (cached(a)) return a;
      const tmp = `${a.file}.${process.pid}.tmp`;
      try {
        await e.make(text, tmp);
        if (!existsSync(tmp) || statSync(tmp).size <= 44) throw new Error('kein Ton erzeugt');
        renameSync(tmp, a.file);
        try {
          prune();
        } catch (err) {
          console.error('[vorlesen] Zwischenspeicher aufräumen:', err);
        }
        return a;
      } catch (err) {
        rmSync(tmp, { force: true });
        why.push(`${e.id.split('|')[0]}: ${messageOf(err)}`);
        if (e !== list.at(-1)) console.error(`[vorlesen] ${why.at(-1)} – nächste Stimme`);
      }
    }
    throw new TtsError('failed', why.join(' · '));
  };

  /** Ton zum Text (aus dem Zwischenspeicher oder neu gesprochen) */
  const audio = (raw: string) => {
    const text = cleanText(raw);
    if (!text || text.length > MAX_TEXT) return Promise.reject(new TtsError('bad', 'Text fehlt oder ist zu lang'));
    const list = ready();
    if (!list.length) return Promise.reject(new TtsError('off', 'Keine Vorlesestimme eingerichtet'));
    const first = target(list[0]!, text);
    if (cached(first)) return Promise.resolve(first);
    const key = `${list.map((e) => e.id).join('/')}|${text}`;
    const same = inflight.get(key);
    if (same) return same;
    if (waiting >= MAX_WAITING) return Promise.reject(new TtsError('busy', 'Vorlesen gerade beschäftigt'));
    waiting++;
    const p = chain
      .then(() => run(text, list))
      .finally(() => {
        waiting--;
        inflight.delete(key);
      });
    chain = p.catch(() => {});
    inflight.set(key, p);
    return p;
  };

  const has = (raw: string) => {
    const first = ready()[0];
    return !!first && existsSync(target(first, cleanText(raw)).file);
  };

  return { available: () => ready().length > 0, has, audio };
}
