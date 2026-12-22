// Notfall-Werkzeug: Passwort zuruecksetzen, wenn man sich ausgesperrt hat.
//   node server/cli.ts <benutzername>      (fragt das neue Passwort verdeckt ab)
// Linux-Server als root: runuser -u kompass -- node server/cli.ts <benutzername> (Rechte des Dienstes, dem data/ gehört)
// Das Passwort steht bewusst NICHT in der Befehlszeile: dort sähen es andere Konten des Rechners (Prozessliste).
// Server vorher stoppen (bash scripts/service.sh stop) – läuft er noch auf diesen Daten, bricht das Werkzeug ab (sonst überschriebe er die Datei).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { hashPassword, passwordProblem } from './auth.ts';
import { holdDataDir } from './cliGuard.ts';
import { readSecret } from './cliPrompt.ts';
import { flush, getDb, initStore } from './store.ts';

const [username, extra] = process.argv.slice(2);
if (!username || extra) {
  console.error(
    'Aufruf: node server/cli.ts <benutzername>\nLinux-Server als root: runuser -u kompass -- node server/cli.ts <benutzername>\nDas neue Passwort wird danach verdeckt abgefragt.',
  );
  process.exit(1);
}
if (existsSync('.env')) process.loadEnvFile('.env'); // PORT und DATA_DIR wie beim Dienst
const dataDir = process.env.DATA_DIR ?? './data';
// Kein db.json ⇒ falscher Ordner (anderes DATA_DIR, falsches Verzeichnis): nicht still eine leere Datenbank anlegen
if (!existsSync(join(dataDir, 'db.json'))) {
  console.error(`✘ Keine Kompass-Daten in ${dataDir} – im Kompass-Ordner aufrufen (DATA_DIR wie beim Dienst).`);
  process.exit(1);
}
holdDataDir(dataDir);
initStore();
const user = getDb().users.find((u) => u.username === username);
if (!user) {
  console.error(
    `Benutzer "${username}" nicht gefunden. Vorhanden: ${
      getDb()
        .users.map((u) => u.username)
        .join(', ') || '(keine)'
    }`,
  );
  process.exit(1);
}
const password = await readSecret('Neues Passwort: ');
if (process.stdin.isTTY && password !== (await readSecret('Noch einmal: '))) {
  console.error('Die beiden Eingaben sind verschieden.');
  process.exit(1);
}
const problem = passwordProblem(password);
if (problem) {
  console.error(problem);
  process.exit(1);
}
user.passwordHash = await hashPassword(password);
getDb().sessions = getDb().sessions.filter((s) => s.userId !== user.id);
flush();
console.log(`Passwort fuer "${username}" gesetzt, alle Sitzungen beendet.`);
process.exit(0);
