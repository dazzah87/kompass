import { CircleCheck, Download, TriangleAlert } from 'lucide-react';
import { backupProblem } from '../../../shared/problems';
import { useBackupStatus } from '../../hooks';
import { fmt } from '../../lib/date';
import { Card, SetRow } from './common';

export function DataSettings() {
  const backup = useBackupStatus().data;
  const problem = backupProblem(backup);
  return (
    <>
      <Card
        title="Daten & Sicherung"
        hint="Kompass sichert sich jeden Tag selbst und behält die letzten 14 Tage."
        info={
          <>
            <p>
              Alle Daten liegen auf eurem Server in <code>data/db.json</code>, die Sicherungen in <code>data/backups/</code>. Eine
              zusätzliche entsteht vor jedem Update, das den Aufbau der Daten ändert.
            </p>
            <p>
              Für eine vollständige Sicherung samt Logins den Ordner <code>data/</code> kopieren.
            </p>
          </>
        }
      >
        <SetRow
          title="Export"
          hint="Alle Daten als Datei, bitte vertraulich behandeln"
          info="Eine JSON-Datei mit Terminen, Aufgaben, Personen und Kalender-Links, aber ohne Passwörter. Zum Ansehen oder Weitergeben, nicht zum Zurückspielen."
        >
          <a className="btn ghost sm" href="/api/admin/export" download>
            <Download size={16} /> Herunterladen
          </a>
        </SetRow>
      </Card>
      <Card
        title="Sicherung am zweiten Ort"
        hint="Täglich eine verschlüsselte Kopie der Daten und Fotos, falls der Server ausfällt. 30 Tage bleiben erhalten."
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
