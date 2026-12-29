// Mithören für „Kurz gemeldet“: startet scripts/listen.py (faster-whisper, eingerichtet von scripts/whisper.sh in
// .whisper/), solange jemand den Nachrichtensender mit der Karte offen hat, und merkt sich das Gehörte der letzten Minuten
// (nur im Speicher). Niemand fragt mehr ⇒ nach 90 s Schluss (schont die Seedbox). Stürzt es ab, wartet Kompass immer
// länger bis zum nächsten Versuch und meldet das höchstens einmal je Stunde. Nicht eingerichtet ⇒ kein Mithören,
// „Kurz gemeldet“ nimmt dann die Themen aus dem Stream (server/addons/news/news.ts).
import { spawn } from 'node:child_process';
import { childEnv } from '../../childEnv.ts';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import type { Station } from '../../../shared/addons/music/home.ts';
import { messageOf } from '../../errorKind.ts';

export type Heard = { at: string; text: string };
/** off = nicht eingerichtet · start = läuft, noch nichts gehört · live = hört mit · pause = gestört, neuer Versuch später */
export type EarState = 'off' | 'start' | 'live' | 'pause';
/** `text`: die letzten ~20 s · `heard`: alle Stücke der letzten 3 min (für den Text eines ganzen Beitrags) */
export type Hearing = { live: boolean; state: EarState; text: string | null; heard: Heard[] };
type Child = {
  stdin?: NodeJS.WritableStream | null;
  stdout: NodeJS.ReadableStream | null;
  stderr: NodeJS.ReadableStream | null;
  kill: (signal?: NodeJS.Signals) => boolean;
  on: (ev: 'close' | 'error', f: (e?: unknown) => void) => unknown;
};
type Spawn = (bin: string, args: string[]) => Child;

const KEEP_MS = 3 * 60_000;
const IDLE_MS = 90_000;
/** Das Neueste darf so alt sein, sonst gilt das Mithören als „nicht live“ (Stücke kommen alle 10 s) */
const LIVE_MS = 75_000;
/** So weit zurück zählt Gehörtes zum Thema von jetzt (die letzten ~20 s) */
const WINDOW_MS = 20_000;
const BACKOFF_MS = [30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000];
const LOG_EVERY_MS = 3_600_000;
/** Läuft, aber so lange nichts geschrieben ⇒ hängt (Stream steht, Erkennung hängt) ⇒ beenden und später neu */
const STALL_MS = 3 * 60_000;
/** Spickzettel höchstens so lang (Whisper nimmt ohnehin nur etwa 220 Wortteile davon) */
const HINT_MAX = 600;
/** So lange darf ein Lauf nach dem Beenden noch brauchen, dann hart beenden (hängt z. B. in der Erkennung) */
const KILL_MS = 5_000;

/** Lauf beenden: erst höflich, und ist er nach KILL_MS noch da, hart */
function end(c: Child) {
  let closed = false;
  c.on('close', () => (closed = true));
  c.kill();
  setTimeout(() => closed || c.kill('SIGKILL'), KILL_MS).unref();
}

type State = {
  child: Child | null;
  heard: Heard[];
  wanted: number;
  /** letzte Ausgabe bzw. Start, auf der Uhr der Abrufe */
  alive: number;
  failures: number;
  nextTry: number;
  logged: number;
  /** Spickzettel für die Spracherkennung (Namen aus den Schlagzeilen), zuletzt an den Lauf geschickt */
  hint: string;
  sent: string;
};

export function createListener(
  dir: string,
  script: string,
  run: Spawn = (b, a) => spawn(b, a, { stdio: ['pipe', 'pipe', 'pipe'], env: childEnv() }),
) {
  const python = join(dir, 'venv', 'bin', 'python');
  const model = join(dir, 'model');
  const ready = () => existsSync(python) && existsSync(join(model, 'model.bin')) && existsSync(script);
  const by = new Map<string, State>();
  let toldMissing = false;

  const warn = (st: State, id: string, msg: string, now: number) => {
    if (now - st.logged < LOG_EVERY_MS) return;
    st.logged = now;
    console.warn(`[home] Mithören bei ${id}: ${msg}`);
  };

  /** Lauf ist gescheitert (Absturz, nicht startbar, hängt): später neu, mit wachsender Pause */
  function fail(s: Station, st: State, why: string) {
    const c = st.child;
    st.child = null;
    if (c) end(c);
    const wait = BACKOFF_MS[Math.min(st.failures, BACKOFF_MS.length - 1)]!;
    st.failures += 1;
    st.nextTry = st.wanted + wait; // Uhr der Abrufe (hearing)
    warn(st, s.id, `${why} – neuer Versuch in ${Math.round(wait / 60_000) || 1} min`, st.wanted);
  }

  function start(s: Station, st: State) {
    const child = run(python, [script, model, s.stream]);
    st.child = child;
    st.alive = st.wanted;
    st.sent = '';
    child.stdin?.on('error', () => {}); // Lauf schon beendet: „close“ kümmert sich
    let lastErr = '';
    if (child.stderr) createInterface({ input: child.stderr }).on('line', (l) => (lastErr = l.slice(0, 200)));
    if (child.stdout)
      createInterface({ input: child.stdout }).on('line', (line) => {
        try {
          const v = JSON.parse(line) as Partial<Heard>;
          if (typeof v.at !== 'string' || typeof v.text !== 'string' || !Number.isFinite(Date.parse(v.at))) return;
          st.heard.push({ at: v.at, text: v.text.slice(0, 2000) });
          st.alive = st.wanted;
          st.failures = 0;
        } catch {
          /* keine JSON-Zeile (z. B. Hinweis einer Bibliothek) – überspringen */
        }
      });
    // „close“ statt „exit“: dann ist auch die letzte Fehlerzeile gelesen
    child.on('close', () => st.child === child && fail(s, st, `beendet${lastErr ? ` (${lastErr})` : ''}`));
    child.on('error', (e) => st.child === child && fail(s, st, `startet nicht (${messageOf(e)})`));
  }

  /** Läufe ohne Nachfrage beenden */
  function sweep(now: number) {
    for (const st of by.values())
      if (st.child && now - st.wanted > IDLE_MS) {
        const c = st.child;
        st.child = null;
        st.heard = [];
        end(c);
      }
  }

  /** Neuen Spickzettel als eine Zeile an den laufenden Lauf (scripts/listen.py liest ihn vor jedem Stück) */
  function tell(st: State) {
    if (!st.child?.stdin || st.hint === st.sent) return;
    const hint = st.hint;
    st.sent = hint;
    // ging das Schreiben schief, beim nächsten Abruf noch einmal (sonst bliebe der alte Spickzettel, bis sich die Schlagzeilen ändern)
    st.child.stdin.write(`${hint}\n`, (e) => {
      if (e && st.sent === hint) st.sent = '';
    });
  }

  /** Gehörtes des Senders (die letzten ~20 s); startet das Mithören bei Bedarf. `hint`: Namen und Begriffe aus den
   *  aktuellen Schlagzeilen, die die Spracherkennung bevorzugt (kostet keine Rechenzeit, erfindet nichts dazu) */
  function hearing(s: Station, now = Date.now(), hint = ''): Hearing {
    sweep(now);
    if (!ready()) {
      if (!toldMissing) console.warn('[home] Mithören nicht eingerichtet (.whisper fehlt) – Themen kommen aus dem Stream');
      toldMissing = true;
      return { live: false, state: 'off', text: null, heard: [] };
    }
    const st = by.get(s.id) ?? {
      child: null,
      heard: [],
      wanted: now,
      alive: now,
      failures: 0,
      nextTry: 0,
      logged: -LOG_EVERY_MS,
      hint: '',
      sent: '',
    };
    by.set(s.id, st);
    st.wanted = now;
    st.hint = hint.replace(/[\r\n]+/g, ' ').slice(0, HINT_MAX);
    if (st.child && now - st.alive > STALL_MS) fail(s, st, 'seit 3 min nichts gehört');
    if (!st.child && now >= st.nextTry) start(s, st);
    tell(st);
    st.heard = st.heard.filter((h) => now - Date.parse(h.at) <= KEEP_MS);
    const last = st.heard.at(-1);
    const live = !!st.child && !!last && now - Date.parse(last.at) <= LIVE_MS;
    const state: EarState = live ? 'live' : st.child ? 'start' : 'pause';
    // die letzten ~20 s zusammen: ein Stück allein ist oft nur ein halber Satz
    const recent = live ? st.heard.filter((h) => Date.parse(last.at) - Date.parse(h.at) <= WINDOW_MS) : [];
    const text = recent
      .map((h) => h.text)
      .filter(Boolean)
      .join(' ');
    return { live, state, text: text || null, heard: live ? [...st.heard] : [] };
  }

  const stop = () => sweep(Number.POSITIVE_INFINITY);
  return { hearing, sweep, stop, ready };
}

const listener = createListener(resolve('.whisper'), resolve('scripts', 'listen.py'));
setInterval(() => listener.sweep(Date.now()), 30_000).unref();
export const hearing = listener.hearing;
/** beim Beenden des Servers: Mithören sofort stoppen statt auf den nächsten Schreibfehler des Skripts zu warten */
export const stopListening = listener.stop;
