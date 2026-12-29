// „Kurz gemeldet“: Sinn-Vergleich auf dem Server – startet scripts/sense.py (Modell aus .whisper/sense, eingerichtet von
// scripts/whisper.sh), wenn Fingerabdrücke gebraucht werden, und beendet es nach 90 s ohne Auftrag. Fingerabdrücke der
// Meldungen bleiben im Speicher (je Text einmal rechnen). Nicht eingerichtet oder gestört ⇒ `null`, „Kurz gemeldet“ nimmt
// dann den Wortabgleich (shared/addons/news/news.ts). Fehler höchstens einmal je Stunde im Protokoll.
import { spawn } from 'node:child_process';
import { childEnv } from '../../childEnv.ts';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { messageOf } from '../../errorKind.ts';

type Child = {
  stdin?: NodeJS.WritableStream | null;
  stdout: NodeJS.ReadableStream | null;
  stderr: NodeJS.ReadableStream | null;
  kill: (signal?: NodeJS.Signals) => boolean;
  on: (ev: 'close' | 'error', f: (e?: unknown) => void) => unknown;
};
type Spawn = (bin: string, args: string[]) => Child;
type Vec = number[];

const IDLE_MS = 90_000;
/** so lange darf ein Auftrag dauern (erstes Mal: alle Meldungen auf einmal, auf der Seedbox einige Sekunden) */
const ASK_MS = 60_000;
const BATCH = 32;
const CACHE = 2_000;
const RETRY_MS = 10 * 60_000;
const LOG_EVERY_MS = 3_600_000;
const KILL_MS = 5_000;

const isVecs = (v: unknown, n: number): v is Vec[] =>
  Array.isArray(v) && v.length === n && v.every((x) => Array.isArray(x) && x.length > 0 && x.every((y) => typeof y === 'number'));

export function createSense(
  dir: string,
  script: string,
  run: Spawn = (b, a) => spawn(b, a, { stdio: ['pipe', 'pipe', 'pipe'], env: childEnv() }),
) {
  const python = join(dir, 'venv', 'bin', 'python');
  const model = join(dir, 'sense');
  const ready = () => existsSync(python) && existsSync(join(model, 'model.onnx')) && existsSync(script);
  let child: Child | null = null;
  let used = 0;
  let nextTry = 0;
  let logged = -LOG_EVERY_MS;
  let seq = 0;
  /** wann der Prozess zuletzt etwas geantwortet hat (oder gestartet ist) */
  let heard = 0;
  const waiting = new Map<number, (v: Vec[] | null) => void>();
  const cache = new Map<string, Vec>();
  const inflight = new Map<string, Promise<Vec | null>>();

  function stop() {
    const c = child;
    child = null;
    for (const f of [...waiting.values()]) f(null);
    if (!c) return;
    let closed = false;
    c.on('close', () => (closed = true));
    c.kill();
    setTimeout(() => closed || c.kill('SIGKILL'), KILL_MS).unref();
  }

  let loggedAsk = -LOG_EVERY_MS;
  /** höchstens einmal je Stunde ins Protokoll – getrennt für Störungen und einzelne gescheiterte Aufträge */
  function note(msg: string, ask = false) {
    const now = Date.now();
    if (now - (ask ? loggedAsk : logged) < LOG_EVERY_MS) return;
    if (ask) loggedAsk = now;
    else logged = now;
    console.warn(`[home] Sinn-Vergleich: ${msg}`);
  }

  function fail(why: string) {
    stop();
    nextTry = Date.now() + RETRY_MS;
    note(`${why} – neuer Versuch in 10 min, bis dahin Wortabgleich`);
  }

  function start() {
    const c = run(python, [script, model]);
    child = c;
    c.stdin?.on('error', () => {}); // schon beendet: „close“ kümmert sich
    let lastErr = '';
    heard = Date.now();
    if (c.stderr) createInterface({ input: c.stderr }).on('line', (l) => (lastErr = l.slice(0, 200)));
    if (c.stdout)
      createInterface({ input: c.stdout }).on('line', (line) => {
        heard = Date.now();
        try {
          const v = JSON.parse(line) as { id?: unknown; vecs?: unknown; error?: unknown };
          if (typeof v.error === 'string') note(`Auftrag gescheitert (${v.error.slice(0, 200)}) – dafür Wortabgleich`, true);
          if (typeof v.id === 'number') waiting.get(v.id)?.(Array.isArray(v.vecs) ? (v.vecs as Vec[]) : null);
        } catch {
          /* keine JSON-Zeile (Hinweis einer Bibliothek) – überspringen */
        }
      });
    c.on('close', () => child === c && fail(`beendet${lastErr ? ` (${lastErr})` : ''}`));
    c.on('error', (e) => child === c && fail(`startet nicht (${messageOf(e)})`));
  }

  function ask(texts: string[], now: number): Promise<Vec[] | null> {
    if (!child) {
      if (!ready() || now < nextTry) return Promise.resolve(null);
      start();
    }
    used = now;
    const id = ++seq;
    return new Promise((done) => {
      // hängt der Prozess (läuft, antwortet aber nicht), käme nie wieder etwas ⇒ beenden, Pause, Wortabgleich
      const timer = setTimeout(() => {
        finish(null);
        // nur, wenn der Prozess so lange gar nichts gesagt hat – arbeitet er noch frühere Stapel ab, ist er nicht hängend
        if (child && Date.now() - heard >= ASK_MS) fail(`antwortet nicht (${ASK_MS / 1000} s)`);
      }, ASK_MS);
      timer.unref?.();
      function finish(v: Vec[] | null) {
        clearTimeout(timer);
        waiting.delete(id);
        done(isVecs(v, texts.length) ? v : null);
      }
      waiting.set(id, finish);
      child?.stdin?.write(`${JSON.stringify({ id, texts })}\n`);
    });
  }

  function remember(text: string, v: Vec) {
    cache.set(text, v);
    if (cache.size > CACHE) cache.delete(cache.keys().next().value!);
  }

  /** Fingerabdrücke zu den Texten (Reihenfolge wie übergeben); null = gerade keiner zu haben */
  function vectors(texts: string[], now = Date.now()): Promise<(Vec | null)[]> {
    const missing = [...new Set(texts.filter((t) => !cache.has(t) && !inflight.has(t)))];
    for (let i = 0; i < missing.length; i += BATCH) {
      const part = missing.slice(i, i + BATCH);
      const answer = ask(part, now);
      part.forEach((t, j) => {
        const one = answer.then((v) => {
          inflight.delete(t);
          if (v) remember(t, v[j]!);
          return v ? v[j]! : null;
        });
        inflight.set(t, one);
      });
    }
    return Promise.all(texts.map((t) => cache.get(t) ?? inflight.get(t) ?? null));
  }

  /** ohne Auftrag ⇒ beenden (schont die Seedbox) */
  const sweep = (now: number) => child && now - used > IDLE_MS && stop();
  /** eingerichtet und nicht gerade in der Pause nach einem Fehler */
  const usable = (now = Date.now()) => ready() && (!!child || now >= nextTry);
  return { vectors, sweep, stop, usable };
}

const sense = createSense(resolve('.whisper'), resolve('scripts', 'sense.py'));
setInterval(() => sense.sweep(Date.now()), 30_000).unref();
export const senseVectors = sense.vectors;
export const senseUsable = sense.usable;
export const stopSense = sense.stop;
