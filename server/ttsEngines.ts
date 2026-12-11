// Woher der Ton kommt (server/tts.ts probiert der Reihe nach): Microsofts Online-Stimme (wie im Edge-Browser, über
// node-edge-tts) und Piper mit „Eva“ auf diesem Rechner (eingerichtet von scripts/piper.sh in .piper/).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { EdgeTTS } from 'node-edge-tts';

export type Engine = {
  /** Teil des Schlüssels im Zwischenspeicher: andere Stimme ⇒ andere Datei */
  id: string;
  ext: 'wav' | 'mp3';
  ready: () => boolean;
  /** schreibt den gesprochenen Text nach out; scheitert mit Error */
  make: (text: string, out: string) => Promise<void>;
};

export const PIPER_VOICE = 'de_DE-eva_k-x_low';
/** Etwas langsamer als normal – für Kinder (wie rate 0.9 bei der Gerätestimme) */
const PIPER_LENGTH = '1.1';

export function piperEngine(piperDir: string, timeoutMs = 20_000): Engine {
  const bin = join(piperDir, 'piper', 'piper');
  const model = join(piperDir, 'voices', `${PIPER_VOICE}.onnx`);
  return {
    id: `piper|${PIPER_VOICE}|${PIPER_LENGTH}`,
    ext: 'wav',
    ready: () => existsSync(bin) && existsSync(model),
    make: (text, out) => new Promise((resolve, reject) => {
      const child = spawn(bin, ['-q', '-m', model, '-f', out, '--length_scale', PIPER_LENGTH], { stdio: ['pipe', 'ignore', 'pipe'] });
      let err = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
      child.stderr.on('data', (d: Buffer) => { err = (err + d.toString()).slice(-400); });
      child.on('error', (e) => { clearTimeout(timer); reject(new Error(`Piper startet nicht: ${e.message}`)); });
      child.on('close', (code, signal) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(`Piper endete mit ${signal ?? code}${err ? `: ${err.trim()}` : ''}`));
      });
      child.stdin.on('error', () => {}); // endet Piper vorzeitig, kommt der Grund über „close“
      child.stdin.end(`${text}\n`);
    }),
  };
}

/** Nach einem Fehler so lange nicht mehr bei Microsoft fragen (spart je Satz das Warten aufs Zeitlimit) */
export const EDGE_PAUSE_MS = 10 * 60_000;
type Speak = (voice: string, text: string, out: string) => Promise<void>;
const edgeSpeak: Speak = (voice, text, out) =>
  new EdgeTTS({ voice, lang: 'de-DE', outputFormat: 'audio-24khz-48kbitrate-mono-mp3', rate: '-10%', timeout: 10_000 }).ttsPromise(text, out);

/** voice() = Name der Microsoft-Stimme laut Einstellungen ('' = keine gewählt) */
export function edgeEngine(voice: () => string, speak: Speak = edgeSpeak, now = () => Date.now()): Engine {
  let pausedUntil = 0;
  return {
    get id() { return `edge|${voice()}|-10%`; },
    ext: 'mp3',
    ready: () => voice() !== '' && now() >= pausedUntil,
    make: async (text, out) => {
      try {
        await speak(voice(), text, out);
      } catch (e) {
        pausedUntil = now() + EDGE_PAUSE_MS;
        throw e;
      }
    },
  };
}
