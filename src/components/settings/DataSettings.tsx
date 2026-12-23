import { CircleCheck, Download, TriangleAlert } from 'lucide-react';
import { backupProblem } from '../../../shared/problems';
import { useBackupStatus } from '../../hooks';
import { fmt } from '../../lib/date';
import { Card } from './common';

export function DataSettings() {
  const backup = useBackupStatus().data;
  const problem = backupProblem(backup);
  return (
    <>
      <Card title="Daten & Sicherung" hint="Alle Daten liegen in einer Datei auf eurem Server (data/db.json).">
        <a className="btn ghost" href="/api/admin/export" download>
          <Download size={20} /> Daten exportieren (JSON)
        </a>
        <p className="hint">
          Enthält Termine, Aufgaben, Personen und Kalender-Links – aber keine Passwörter. Zum Ansehen oder Weitergeben, nicht zum
          Zurückspielen. Vertraulich behandeln.
        </p>
        <p className="hint">
          Automatisch: Kompass legt täglich eine Sicherung in <code>data/backups/</code> ab (die letzten 14 Tage) und zusätzlich, bevor ein
          Update die Datenablage umstellt.
        </p>
        <p className="hint u-mb-0">
          Vollständige Sicherung inkl. Logins: den Ordner <code>data/</code> kopieren (z. B. per Time Machine).
        </p>
      </Card>
      <Card
        title="Sicherung am zweiten Ort"
        hint="Falls der Kompass-Rechner ausfällt: täglich eine verschlüsselte Kopie der Daten und Fotos, z. B. in iCloud Drive oder auf einem USB-Stick (letzte 30 Tage)."
      >
        {!backup?.configured ? (
          <p className="hint u-m-0">
            Noch nicht eingerichtet. In der Datei <code>.env</code> <code>BACKUP_DIR</code> (Ordner) und <code>BACKUP_PASSWORD</code> (mind.
            12 Zeichen, gut aufheben!) eintragen, dann auf dem Server <code>kompass-update</code>. Anleitung: docs/SETUP-Linux.md.
          </p>
        ) : (
          <div className="backup-status" data-testid="backup-status">
            {problem ? <TriangleAlert size={20} className="clash-ico" /> : <CircleCheck size={20} className="ok-ico" />}
            <div className="grow">
              <b>{problem ? problem.detail : `Zuletzt gesichert: ${fmt(new Date(backup.lastOkAt!), 'EEEE, d. MMMM, HH:mm')} Uhr`}</b>
              <span className="hint">
                Ordner: <code>{backup.dir}</code> · Zurückspielen (auf dem Server, Kompass vorher anhalten):{' '}
                <code>runuser -u kompass -- node server/restore-cli.ts &lt;datei&gt;</code> · Nur prüfen:{' '}
                <code>runuser -u kompass -- node server/restore-cli.ts --probe &lt;datei&gt;</code> · Anleitung: docs/SETUP-Linux.md
              </span>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
