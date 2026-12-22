// Notfall-Werkzeug: Sicherung zurückspielen.
//   bash scripts/service.sh stop
//   node server/restore-cli.ts <datei>        (data/backups/db-….json oder kompass-….json.enc vom zweiten Ort)
//   bash scripts/service.sh start
// Linux-Server als root: runuser -u kompass -- node server/restore-cli.ts <datei> – sonst folgte das Schreiben mit allen
// Rechten Verknüpfungen, die der Dienst in data/ anlegen kann
// Nur prüfen (Probelauf, Kompass darf weiterlaufen):  node server/restore-cli.ts --probe <datei>
// Üben (echt zurückspielen, aber in einen eigenen Ordner; Kompass darf weiterlaufen):
//   DATA_DIR=./data-uebung node server/restore-cli.ts <datei>
// Verschlüsselte Sicherungen brauchen BACKUP_PASSWORD (aus .env; fehlt es, wird es verdeckt abgefragt).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { holdDataDir, sameDir, serviceDataDir } from './cliGuard.ts';
import { readSecret } from './cliPrompt.ts';
import { restoreBackup } from './restore.ts';

if (existsSync('.env')) process.loadEnvFile('.env'); // setzt nichts, was beim Aufruf schon gesetzt ist
const probe = process.argv.includes('--probe');
const file = process.argv.slice(2).find((a) => a !== '--probe');
if (!file) {
  console.error('Welche Datei? node server/restore-cli.ts <datei>   (nur prüfen: node server/restore-cli.ts --probe <datei>)');
  process.exit(1);
}
const dataDir = resolve(process.env.DATA_DIR ?? './data');
if (!probe) holdDataDir(dataDir);
// Übung nur, wenn der Ordner nicht der des Dienstes ist – auch wenn DATA_DIR beim Aufruf auf die echten Daten zeigt.
// Sonst stünde unten „rm -rf“ für die echten Daten da.
const drill = !sameDir(dataDir, serviceDataDir());
let password = process.env.BACKUP_PASSWORD ?? '';
if (!password && file.endsWith('.enc')) password = await readSecret('Passwort der Sicherung (BACKUP_PASSWORD): ');
try {
  const r = restoreBackup(resolve(file), dataDir, password, { probe });
  const what = `${r.members} Personen, ${r.events} eigene Termine, ${r.photos} Fotos (Datenstand v${r.version})`;
  if (r.lockedAccounts)
    console.warn(
      `⚠ ${r.lockedAccounts} Kalender-Zugänge oder -Links lassen sich mit dem Schlüssel dieser Sicherung nicht öffnen – diese Konten danach neu verbinden bzw. Links neu eintragen.`,
    );
  if (probe) {
    console.log(`✔ Probelauf geklappt: Die Sicherung lässt sich öffnen und zurückspielen – ${what}. Nichts wurde verändert.`);
  } else {
    console.log(`✔ Zurückgespielt nach ${dataDir}: ${what}.`);
    if (r.savedCurrentAs) console.log(`  Der bisherige Stand liegt in ${r.savedCurrentAs}`);
    if (r.savedPhotosAs) console.log(`  Die bisherigen Fotos liegen in ${r.savedPhotosAs}`);
    if (drill)
      console.log(
        `  Übung: Kompass nicht mit diesem Ordner starten (Erinnerungen und Kalender-Abgleich liefen sonst doppelt). Danach löschen: rm -rf "${dataDir}"`,
      );
    else console.log('  Jetzt starten: bash scripts/service.sh start');
  }
} catch (e) {
  console.error(`✘ ${(e as Error).message}`);
  process.exit(1);
}
