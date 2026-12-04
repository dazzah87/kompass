// Notfall-Werkzeug: Sicherung zurückspielen.
//   npm run service:stop
//   npm run restore -- <datei>        (data/backups/db-….json oder kompass-….json.enc vom zweiten Ort)
//   npm run service:start
// Verschlüsselte Sicherungen brauchen BACKUP_PASSWORD (aus .env).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { restoreBackup } from './restore.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
const file = process.argv[2];
if (!file) { console.error('Welche Datei? npm run restore -- <datei>'); process.exit(1); }
const port = process.env.PORT ?? '8787';
const running = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
if (running) { console.error('Kompass läuft noch – sonst würde er die Datei gleich wieder überschreiben. Erst: npm run service:stop'); process.exit(1); }
try {
  const r = restoreBackup(resolve(file), resolve(process.env.DATA_DIR ?? './data'), process.env.BACKUP_PASSWORD ?? '');
  console.log(`✔ Zurückgespielt: ${r.members} Personen, ${r.events} eigene Termine (Datenstand v${r.version}).`);
  if (r.savedCurrentAs) console.log(`  Der bisherige Stand liegt in ${r.savedCurrentAs}`);
  console.log('  Jetzt starten: npm run service:start');
} catch (e) {
  console.error(`✘ ${(e as Error).message}`);
  process.exit(1);
}
