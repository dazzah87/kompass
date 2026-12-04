// Fusszeile der Einstellungen: Version und Git-Stand; Warnung, wenn App und Server nicht zusammenpassen.
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { mismatch, versionLabel, type Build } from '../../lib/version';

const APP: Build = { version: __APP_VERSION__, ...__APP_GIT__ };

export function VersionInfo() {
  const server = useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: 60_000 });
  const off = mismatch(APP, server.data);
  return (
    <footer className="version-info hint" data-testid="version">
      <span>Kompass {versionLabel(APP)}</span>
      {off && server.data && (
        <div className="note err version-off">
          <span>Der Server läuft mit einem anderen Stand: {versionLabel({ version: server.data.version, commit: server.data.commit ?? null, date: server.data.date ?? null })}.</span>
          <span>Erst neu laden – hilft das nicht, am Mac <code>npm run update</code> ausführen.</span>
          <button className="btn sm" onClick={() => location.reload()}>Neu laden</button>
        </div>
      )}
    </footer>
  );
}
