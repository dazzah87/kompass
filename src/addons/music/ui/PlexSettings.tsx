// Einstellungen → Funktionen, Karte „Plex“ (nur Eltern, nur mit eingeschaltetem Musik): eigenen Plex-Server verbinden,
// damit der Player im Bereich „Musik“ Alben und Interpreten spielt. Der Schlüssel bleibt verschlüsselt auf dem Kompass-Rechner.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PLEX_DEFAULT_URL, type PlexStatus } from '../../../../shared/addons/music/plex';
import { plexApi } from '../apiPlex';
import { useApp } from '../../../ctx';
import { Field } from '../../../components/ui';
import { Card, SetRow } from '../../../components/settings/common';
import { errMsg } from '../../../lib/mutationErrors';
import { ConnectForm } from '../../../components/settings/ConnectForm';

const KEY = ['plex'];

function PlexForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState(PLEX_DEFAULT_URL);
  const [token, setToken] = useState('');
  const add = useMutation({
    meta: { errorShown: true },
    mutationFn: () => plexApi.connect(url.trim(), token.trim()),
    onSuccess: (s) => {
      qc.setQueryData(KEY, s);
      void qc.invalidateQueries({ queryKey: ['home', 'plex'] });
      onDone();
    },
  });
  const ready = url.trim().length > 0 && token.trim().length >= 8;
  return (
    <ConnectForm what="Plex" add={add} ready={ready} onCancel={onDone}>
      <Field label="Adresse des Plex-Servers">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          inputMode="url"
          maxLength={200}
          autoComplete="off"
        />
      </Field>
      <Field label="Plex-Schlüssel (X-Plex-Token)">
        <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" maxLength={100} />
      </Field>
      <p className="hint">Läuft Plex auf demselben Rechner wie Kompass, passt die vorgeschlagene Adresse.</p>
      <p className="hint">So findest du den Plex-Schlüssel (am Computer im Browser):</p>
      <ol className="hint plex-steps">
        <li>app.plex.tv öffnen und anmelden.</li>
        <li>Ein Album öffnen.</li>
        <li>Bei einem Lied auf „…“ klicken → „Informationen abrufen“ (englisch „Get Info“).</li>
        <li>Unten links „XML anzeigen“ („View XML“) – es öffnet sich eine neue Seite.</li>
        <li>In deren Adresszeile alles hinter „X-Plex-Token=“ kopieren (bis zum nächsten „&amp;“, falls eins folgt) und hier einfügen.</li>
      </ol>
    </ConnectForm>
  );
}

export function PlexSettings() {
  const { canManage } = useApp();
  const qc = useQueryClient();
  const st = useQuery({ queryKey: KEY, queryFn: plexApi.status, enabled: canManage });
  const [form, setForm] = useState(false);
  const off = useMutation({
    meta: { errorShown: true },
    mutationFn: plexApi.disconnect,
    onSuccess: (s: PlexStatus) => {
      qc.setQueryData(KEY, s);
      void qc.invalidateQueries({ queryKey: ['home', 'plex'] });
    },
  });
  if (!canManage) return null;
  const s = st.data;
  return (
    <Card
      id="plex-settings"
      title="Plex"
      hint="Spielt im Bereich „Musik“ eure eigenen Alben ab."
      info="Mit Alben, Interpreten und Suche, auf diesem Gerät oder per AirPlay auf Boxen. Plexamp braucht ihr dafür nicht."
    >
      <SetRow title="Plex-Server" hint={!s ? undefined : s.connected ? `Verbunden mit ${s.url}` : 'Nicht verbunden'}>
        {!s ? null : !s.connected ? (
          !form && (
            <button type="button" className="btn sm" aria-label="Plex verbinden" onClick={() => setForm(true)}>
              Verbinden
            </button>
          )
        ) : (
          <button type="button" className="btn ghost sm" onClick={() => off.mutate()} disabled={off.isPending}>
            Trennen
          </button>
        )}
      </SetRow>
      {form && <PlexForm onDone={() => setForm(false)} />}
      {off.error && (
        <div className="note err" role="alert">
          {errMsg(off.error)}
        </div>
      )}
    </Card>
  );
}
