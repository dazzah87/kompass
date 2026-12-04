import { Download } from 'lucide-react';
import { Card } from './common';

export function DataSettings() {
  return (
    <Card title="Daten & Sicherung" hint="Alle Daten liegen in einer Datei auf eurem Server (data/db.json).">
      <a className="btn ghost" href="/api/admin/export" download><Download size={18} /> Sicherung herunterladen (JSON)</a>
      <p className="hint">Enthält Termine, Aufgaben, Personen und Kalender-Links – aber keine Passwörter. Vertraulich behandeln.</p>
      <p className="hint">Automatisch: Kompass legt täglich eine Sicherung in <code>data/backups/</code> ab (die letzten 14 Tage) und zusätzlich, bevor ein Update die Datenablage umstellt.</p>
      <p className="hint" style={{ marginBottom: 0 }}>Vollständige Sicherung inkl. Logins: den Ordner <code>data/</code> kopieren (z. B. per Time Machine).</p>
    </Card>
  );
}
