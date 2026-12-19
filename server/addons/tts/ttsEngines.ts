// Woher der Ton kommt (server/addons/tts/tts.ts): Piper mit „Eva“ auf diesem Rechner (eingerichtet von scripts/piper.sh in .piper/).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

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

/** Wie Piper gestartet wird: neu (OHF-Voice/piper1-gpl, Python-Umgebung .piper/venv) oder – bis das Update die neue
 *  Fassung eingerichtet hat – das alte Programm (rhasspy/piper, .piper/piper/piper). Beide lesen den Text von stdin. */
export function piperCommand(piperDir: string): { bin: string; args: string[] } | null {
  const python = join(piperDir, 'venv', 'bin', 'python');
  if (existsSync(python)) return { bin: python, args: ['-m', 'piper_tts'] };
  const legacy = join(piperDir, 'piper', 'piper');
  if (existsSync(legacy)) return { bin: legacy, args: ['-q'] };
  return null;
}

export function piperEngine(piperDir: string, timeoutMs = 20_000): Engine {
  const model = join(piperDir, 'voices', `${PIPER_VOICE}.onnx`);
  return {
    id: `piper|${PIPER_VOICE}|${PIPER_LENGTH}`,
    ext: 'wav',
    ready: () => piperCommand(piperDir) !== null && existsSync(model),
    make: (text, out) =>
      new Promise((resolve, reject) => {
        const cmd = piperCommand(piperDir);
        if (!cmd) {
          reject(new Error('Piper fehlt'));
          return;
        }
        // Code-Ordner ist für den Dienst nur lesbar: Python soll keine Zwischendateien (__pycache__) anlegen wollen
        const child = spawn(cmd.bin, [...cmd.args, '-m', model, '-f', out, '--length_scale', PIPER_LENGTH], {
          stdio: ['pipe', 'ignore', 'pipe'],
          env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
        });
        let err = '';
        const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
        child.stderr.on('data', (d: Buffer) => {
          err = (err + d.toString()).slice(-400);
        });
        child.on('error', (e) => {
          clearTimeout(timer);
          reject(new Error(`Piper startet nicht: ${e.message}`));
        });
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
