// Notfall-Werkzeug: Passwort zuruecksetzen, wenn man sich ausgesperrt hat.
//   npm run reset-password -- <benutzername> <neues-passwort>
// Server vorher stoppen (sonst ueberschreibt er die Datei).
import { hashPassword, passwordProblem } from './auth.ts';
import { flush, getDb, initStore } from './store.ts';

const [username, password] = process.argv.slice(2);
if (!username || !password) { console.error('Aufruf: npm run reset-password -- <benutzername> <neues-passwort>'); process.exit(1); }
initStore();
const user = getDb().users.find((u) => u.username === username);
if (!user) {
  console.error(`Benutzer "${username}" nicht gefunden. Vorhanden: ${getDb().users.map((u) => u.username).join(', ') || '(keine)'}`);
  process.exit(1);
}
const problem = passwordProblem(password);
if (problem) { console.error(problem); process.exit(1); }
user.passwordHash = await hashPassword(password);
getDb().sessions = getDb().sessions.filter((s) => s.userId !== user.id);
flush();
console.log(`Passwort fuer "${username}" gesetzt, alle Sitzungen beendet.`);
process.exit(0);
