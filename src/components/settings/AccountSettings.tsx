import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { Card, ROLE_LABEL } from './common';
import { errMsg } from '../../lib/mutationErrors';
import { PersonCard } from './PersonCard';
import { PhoneSetup } from './PhoneSetup';
import { ReminderSettings } from './ReminderSettings';
import { Field } from '../ui';

/** Reiter „Konto“ – nur, was mich selbst betrifft. Reihenfolge: wer bin ich → Profil → Handy → Erinnerungen →
 *  Sicherheit → Abmelden (zerstoererisch, daher zuletzt). API-Schluessel: Reiter „Verwaltung“. */
export function AccountSettings() {
  const { me, members } = useApp();
  const qc = useQueryClient();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pw = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.changePassword(cur, next),
    onSuccess: () => {
      setCur('');
      setNext('');
      setPwMsg({ ok: true, text: 'Passwort geändert. Andere Geräte wurden abgemeldet.' });
      void qc.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (e) => setPwMsg({ ok: false, text: errMsg(e) }),
  });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: api.sessions });
  const revoke = useMutation({ mutationFn: api.revokeSession, onSuccess: () => qc.invalidateQueries({ queryKey: ['sessions'] }) });
  const logout = useMutation({ mutationFn: api.logout, onSettled: () => qc.invalidateQueries() });
  const canEdit = me.role !== 'display';
  const myPerson = members.find((m) => m.id === me.memberId);

  return (
    <>
      <Card title="Mein Konto">
        <div className="list-item">
          <div className="grow">
            <b>{me.displayName}</b>
            <span className="hint">@{me.username}</span>
          </div>
          <span className="role">{ROLE_LABEL[me.role]}</span>
        </div>
      </Card>
      {myPerson && (
        <Card title="Mein Profil" hint="Kalender verbindest du unter „Kalender“.">
          <PersonCard m={myPerson} login={me.username} defaultOpen own />
        </Card>
      )}
      <PhoneSetup /> {/* auch am Wand-Display: dort zeigt man den Code meistens */}
      {canEdit && <ReminderSettings />}
      {canEdit && (
        <Card title="Passwort ändern">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              pw.mutate();
            }}
          >
            <Field label="Aktuelles Passwort">
              <input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
            </Field>
            <Field label="Neues Passwort (min. 10 Zeichen)">
              <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            </Field>
            {pwMsg && <div className={`note ${pwMsg.ok ? 'ok' : 'err'}`}>{pwMsg.text}</div>}
            <button className="btn" type="submit" disabled={!cur || next.length < 10}>
              Ändern
            </button>
          </form>
        </Card>
      )}
      <Card title="Angemeldete Geräte">
        {(sessions.data ?? []).map((s) => (
          <div className="list-item" key={s.id}>
            <div className="grow">
              <b>
                {s.kind === 'token' ? '🔑 ' : ''}
                {s.name}
                {s.current && <span className="muted"> · dieses Gerät</span>}
              </b>
              <span className="hint">Zuletzt aktiv {fmt(new Date(s.lastSeenAt), 'd. MMM, HH:mm')}</span>
            </div>
            {canEdit && !s.current && (
              <button className="btn ghost sm" onClick={() => revoke.mutate(s.id)}>
                Abmelden
              </button>
            )}
          </div>
        ))}
      </Card>
      <button className="btn danger logout" data-testid="logout" onClick={() => logout.mutate()}>
        <LogOut size={20} /> Abmelden
      </button>
    </>
  );
}
