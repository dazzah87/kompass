// Fusszeile der Einstellungen: Version und Git-Stand; Hinweis, wenn App und Server nicht zusammenpassen.
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { reloadToNewest } from '../../lib/swUpdate';
import { mismatch, versionLabel, type Build } from '../../lib/version';

const APP: Build = { version: __APP_VERSION__, ...__APP_GIT__ };

export function VersionInfo() {
  const server = useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: 60_000 });
  const { isAdmin } = useApp();
  const off = mismatch(APP, server.data);
  return (
    <footer className="version-info hint" data-testid="version">
      <span>Kompass {versionLabel(APP)}</span>
      {off && server.data && (
        <div className="note warn version-off">
          <span>
            Der Server läuft mit einem anderen Stand:{' '}
            {versionLabel({ version: server.data.version, commit: server.data.commit ?? null, date: server.data.date ?? null })}.
          </span>
          {/* Neu laden hilft fast immer; das Update auf dem Server kann nur der Verwalter */}
          <span>
            Bitte neu laden.
            {isAdmin && (
              <>
                {' '}
                Hilft das nicht: auf dem Server <code>kompass-update</code> ausführen.
              </>
            )}
          </span>
          <button className="btn sm" onClick={() => void reloadToNewest()}>
            Neu laden
          </button>
        </div>
      )}
    </footer>
  );
}
