import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, LogOut } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { Card, ROLE_LABEL } from './common';
import { errMsg } from '../../lib/mutationErrors';
import { PersonCard } from './PersonCard';
import { PhoneSetup } from './PhoneSetup';
import { ReminderSettings } from './ReminderSettings';
import { Reveal } from '../Reveal';
import { Field } from '../ui';

/** Reiter „Konto“ – nur, was mich selbst betrifft. Reihenfolge: wer bin ich → Profil → Handy → Erinnerungen →
 *  Sicherheit → Abmelden (zerstoererisch, daher zuletzt). API-Schluessel: Reiter „Verwaltung“. */
export function AccountSettings() {
  const { me, members } = useApp();
  const qc = useQueryClient();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [pwOpen, setPwOpen] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pw = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.changePassword(cur, next),
    onSuccess: () => {
      setCur('');
      setNext('');
      setPwOpen(false);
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
      {myPerson ? (
        <Card title="Mein Profil" hint={`Angemeldet als @${me.username} · ${ROLE_LABEL[me.role]}`}>
          <PersonCard m={myPerson} login={me.username} own />
        </Card>
      ) : (
        <Card title={me.displayName} hint={`Angemeldet als @${me.username} · ${ROLE_LABEL[me.role]}`} />
      )}
      <PhoneSetup /> {/* auch am Wand-Display: dort zeigt man den Code meistens */}
      {canEdit && <ReminderSettings />}
      {canEdit && (
        <Card
          title="Passwort"
          hint="Beim Ändern werden deine anderen Geräte abgemeldet."
          action={
            <button
              className="btn ghost sm"
              aria-expanded={pwOpen}
              onClick={() => {
                setPwMsg(null);
                setPwOpen(!pwOpen);
              }}
            >
              {pwOpen ? 'Abbrechen' : 'Ändern'}
            </button>
          }
        >
          <Reveal open={pwOpen}>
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
              <button className="btn" type="submit" disabled={!cur || next.length < 10 || pw.isPending}>
                Passwort speichern
              </button>
            </form>
          </Reveal>
          {pwMsg && (
            <div className={`note ${pwMsg.ok ? 'ok' : 'err'}`} role="status">
              {pwMsg.text}
            </div>
          )}
        </Card>
      )}
      <Card title="Angemeldete Geräte">
        {(sessions.data ?? []).map((s) => (
          <div className="list-item" key={s.id}>
            <div className="grow">
              <b>
                {s.kind === 'token' && <KeyRound size={16} className="u-ic-inline" aria-label="API-Schlüssel" />} {s.name}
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
