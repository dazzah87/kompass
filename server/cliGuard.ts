// Notfall-Werkzeuge (Passwort zurücksetzen, Sicherung zurückspielen) ändern db.json direkt. Läuft Kompass dabei auf
// denselben Daten, überschreibt er die Datei beim nächsten Speichern still mit seinem Stand – darum dieselbe Sperre
// wie der Dienst (server/dataLock.ts): Hält sie ein laufender Kompass, bricht das Werkzeug ab. Solange das Werkzeug
// arbeitet, kann umgekehrt kein Kompass auf diesen Daten starten. Ein anderer Datenordner (Übung) ist nie gesperrt.
import { resolve } from 'node:path';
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
