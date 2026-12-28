// Einstellungen → Funktionen, Karte „Plex“ (nur Eltern, nur mit eingeschaltetem Musik): eigenen Plex-Server verbinden,
// damit der Player im Bereich „Musik“ Alben und Interpreten spielt. Der Schlüssel bleibt verschlüsselt auf dem Kompass-Rechner.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PLEX_DEFAULT_URL, type PlexStatus } from '../../../../shared/addons/music/plex';
import { plexApi } from '../apiPlex';
import { useApp } from '../../../ctx';
import { Field } from '../../../components/ui';
import { Card, SetRow, errMsg } from '../../../components/settings/common';

const KEY = ['plex'];

function ConnectForm({ onDone }: { onDone: () => void }) {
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
    <form
      className="note form-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) add.mutate();
      }}
    >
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
      {add.error && (
        <div className="note err" role="alert">
          {errMsg(add.error)}
        </div>
      )}
      <div className="row">
        <button className="btn sm" type="submit" disabled={!ready || add.isPending}>
          {add.isPending ? 'Verbinde …' : 'Verbinden'}
        </button>
        <button className="btn ghost sm" type="button" onClick={onDone}>
          Abbrechen
        </button>
      </div>
    </form>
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
      hint="Der Player im Bereich „Musik“ spielt dann eure Musik vom Plex-Server: Alben, Interpreten und Suche, im Browser oder per AirPlay auf Boxen. Plexamp braucht es dafür nicht."
    >
      <SetRow title="Plex-Server" hint={!s ? undefined : s.connected ? `Verbunden mit ${s.url}` : 'Nicht verbunden'}>
        {!s ? null : !s.connected ? (
          !form && (
            <button type="button" className="btn sm" onClick={() => setForm(true)}>
              Verbinden
            </button>
          )
        ) : (
          <button type="button" className="btn ghost sm" onClick={() => off.mutate()} disabled={off.isPending}>
            Trennen
          </button>
        )}
      </SetRow>
      {form && <ConnectForm onDone={() => setForm(false)} />}
      {off.error && (
        <div className="note err" role="alert">
          {errMsg(off.error)}
        </div>
      )}
    </Card>
  );
}
