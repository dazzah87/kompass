// Notfall-Werkzeuge (Passwort zurücksetzen, Sicherung zurückspielen) ändern db.json direkt. Läuft Kompass dabei auf
// denselben Daten, überschreibt er die Datei beim nächsten Speichern still mit seinem Stand – darum dieselbe Sperre
// wie der Dienst (server/dataLock.ts): Hält sie ein laufender Kompass, bricht das Werkzeug ab. Solange das Werkzeug
// arbeitet, kann umgekehrt kein Kompass auf diesen Daten starten. Ein anderer Datenordner (Übung) ist nie gesperrt.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { lockDataDir } from './dataLock.ts';

export function holdDataDir(dir = process.env.DATA_DIR ?? './data'): void {
  try {
    process.on('exit', lockDataDir(dir));
  } catch (e) {
    console.error(`✘ ${(e as Error).message}`);
    process.exit(1);
  }
  // Strg-C (z. B. bei der Passwort-Frage): Sperre trotzdem freigeben – „exit“ allein läuft dann nicht
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => process.exit(130));
  console.log(`Datenordner: ${resolve(dir)}`); // falscher Ordner (anderes DATA_DIR) fällt so sofort auf
}

/** Datenordner des Dienstes: DATA_DIR aus .env (im aktuellen Ordner), sonst ./data – unabhängig davon, was beim Aufruf gesetzt ist */
export function serviceDataDir(envFile = '.env'): string {
  const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
  return resolve(env.DATA_DIR ?? './data');
}

/** Derselbe Ordner? Auch über einen Verweis (Symlink) hinweg, soweit er schon existiert */
export function sameDir(a: string, b: string): boolean {
  const real = (p: string) => {
    try {
      return realpathSync(p);
    } catch {
      return resolve(p);
    }
  };
  return real(a) === real(b);
}
