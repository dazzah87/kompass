// Einstellungen → Funktionen, Karte „Cookidoo“ (nur Eltern, nur mit eingeschalteter Einkaufsliste): Einkaufsliste mit der
// Cookidoo-Einkaufsliste (Thermomix) verbinden, abgleichen, trennen. Das Passwort geht nur einmal an Vorwerk.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cookidooApi } from './apiCookidoo';
import { useApp } from '../../ctx';
import { Field } from '../../components/ui';
import { Card, SetRow, errMsg } from '../../components/settings/common';

const KEY = ['cookidoo'];
const time = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

function ConnectForm({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const add = useMutation({
    meta: { errorShown: true },
    mutationFn: () => cookidooApi.connect(email.trim(), password),
    onSuccess: (s) => {
      qc.setQueryData(KEY, s);
      void qc.invalidateQueries({ queryKey: ['todos'] });
      onDone();
    },
  });
  const ready = email.includes('@') && password.length > 0;
  return (
    <form
      className="note form-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) add.mutate();
      }}
    >
      <Field label="E-Mail des Cookidoo-Kontos">
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          inputMode="email"
          maxLength={200}
          autoComplete="off"
        />
      </Field>
      <Field label="Cookidoo-Passwort">
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={200} />
      </Field>
      <p className="hint">Das Passwort geht nur einmal an Vorwerk und wird nicht gespeichert.</p>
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

export function CookidooSettings() {
  const { canManage } = useApp();
  const qc = useQueryClient();
  const st = useQuery({ queryKey: KEY, queryFn: cookidooApi.status, enabled: canManage });
  const [form, setForm] = useState(false);
  const done = {
    onSuccess: (s: Awaited<ReturnType<typeof cookidooApi.status>>) => {
      qc.setQueryData(KEY, s);
      void qc.invalidateQueries({ queryKey: ['todos'] });
    },
  };
  const sync = useMutation({ meta: { errorShown: true }, mutationFn: cookidooApi.sync, ...done });
  const off = useMutation({ meta: { errorShown: true }, mutationFn: cookidooApi.disconnect, ...done });
  if (!canManage) return null;
  const s = st.data;
  const hint = !s
    ? 'Einkaufsliste mit Cookidoo (Thermomix) abgleichen'
    : !s.connected
      ? 'Nicht verbunden'
      : (s.error ?? (s.lastSync ? `Abgeglichen um ${time(s.lastSync)} Uhr` : 'Wird abgeglichen …'));
  return (
    <Card
      id="cookidoo-settings"
      title="Cookidoo"
      hint="Die Einkaufsliste gleicht sich in beide Richtungen mit der Cookidoo-Einkaufsliste ab, auch die Zutaten aus Rezepten. Inoffiziell: Vorwerk bietet dafür keine Schnittstelle, eine Änderung bei Cookidoo kann den Abgleich unterbrechen."
    >
      <SetRow title={s?.email ?? 'Cookidoo-Konto'} hint={hint}>
        {!s ? null : !s.connected || s.reconnect ? (
          !form && (
            <button type="button" className="btn sm" onClick={() => setForm(true)}>
              {s.connected ? 'Neu verbinden' : 'Verbinden'}
            </button>
          )
        ) : (
          <div className="row">
            <button type="button" className="btn ghost sm" onClick={() => sync.mutate()} disabled={sync.isPending}>
              {sync.isPending ? 'Gleiche ab …' : 'Abgleichen'}
            </button>
            <button type="button" className="btn ghost sm" onClick={() => off.mutate()} disabled={off.isPending}>
              Trennen
            </button>
          </div>
        )}
      </SetRow>
      {form && <ConnectForm onDone={() => setForm(false)} />}
      {(sync.error ?? off.error) && (
        <div className="note err" role="alert">
          {errMsg(sync.error ?? off.error)}
        </div>
      )}
    </Card>
  );
}
