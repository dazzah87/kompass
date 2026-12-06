import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, LogOut } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { fmt } from '../../lib/date';
import { Card, ROLE_LABEL, errMsg } from './common';
import { PersonCard } from './PersonCard';
import { PhoneSetup } from './PhoneSetup';
import { ReminderSettings } from './ReminderSettings';
import { Field } from '../ui';

/** Reihenfolge: wer bin ich → Profil → Erinnerungen → Sicherheit → Abmelden (zerstoererisch, daher zuletzt) */
export function AccountSettings({ advanced = false }: { advanced?: boolean }) {
  const { me, members } = useApp();
  const qc = useQueryClient();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pw = useMutation({
    mutationFn: () => api.changePassword(cur, next),
    onSuccess: () => { setCur(''); setNext(''); setPwMsg({ ok: true, text: 'Passwort geändert. Andere Geräte wurden abgemeldet.' }); void qc.invalidateQueries({ queryKey: ['sessions'] }); },
    onError: (e) => setPwMsg({ ok: false, text: errMsg(e) }),
  });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: api.sessions });
  const revoke = useMutation({ mutationFn: api.revokeSession, onSuccess: () => qc.invalidateQueries({ queryKey: ['sessions'] }) });
  const [tokName, setTokName] = useState('');
  const [newToken, setNewToken] = useState<string | null>(null);
  const tok = useMutation({ mutationFn: () => api.createToken(tokName || 'API-Token'), onSuccess: (r) => { setNewToken(r.token); setTokName(''); void qc.invalidateQueries({ queryKey: ['sessions'] }); } });
  const logout = useMutation({ mutationFn: api.logout, onSettled: () => qc.invalidateQueries() });
  const canEdit = me.role !== 'display';
  const myPerson = members.find((m) => m.id === me.memberId);

  return (
    <>
      <Card title="Mein Konto">
        <div className="list-item">
          <div className="grow"><b>{me.displayName}</b><span className="hint">@{me.username}</span></div>
          <span className="role">{ROLE_LABEL[me.role]}</span>
        </div>
      </Card>
      {myPerson && <Card title="Mein Profil & meine Kalender"><PersonCard m={myPerson} login={me.username} defaultOpen /></Card>}
      {!myPerson && canEdit && <Card title="Meine Kalender"><p className="hint" style={{ margin: 0 }}>Dein Login ist noch keiner Person zugeordnet. Kalender verbindest du im Reiter <b>Familie</b> – Person antippen → „Kalender verbinden“.</p></Card>}
      <PhoneSetup /> {/* auch am Wand-Display: dort zeigt man den Code meistens */}
      {canEdit && <ReminderSettings />}
      {canEdit && (
        <Card title="Passwort ändern">
          <form onSubmit={(e) => { e.preventDefault(); pw.mutate(); }}>
            <Field label="Aktuelles Passwort"><input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
            <Field label="Neues Passwort (min. 10 Zeichen)"><input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
            {pwMsg && <div className={`note ${pwMsg.ok ? 'ok' : 'err'}`}>{pwMsg.text}</div>}
            <button className="btn" type="submit" disabled={!cur || next.length < 10}>Ändern</button>
          </form>
        </Card>
      )}
      <Card title={advanced ? 'Angemeldete Geräte & App-Zugänge' : 'Angemeldete Geräte'}>
        {(sessions.data ?? []).map((s) => (
          <div className="list-item" key={s.id}>
            <div className="grow">
              <b>{s.kind === 'token' ? '🔑 ' : ''}{s.name}{s.current && <span className="muted"> · dieses Gerät</span>}</b>
              <span className="hint">Zuletzt aktiv {fmt(new Date(s.lastSeenAt), 'd. MMM, HH:mm')}</span>
            </div>
            {!s.current && <button className="btn ghost sm" onClick={() => revoke.mutate(s.id)}>Abmelden</button>}
          </div>
        ))}
        {canEdit && advanced && (
          <>
            <div className="sep">Neuer API-Schlüssel (iOS-App, Kurzbefehle)</div>
            <form className="addbar" style={{ marginTop: 0 }} onSubmit={(e) => { e.preventDefault(); tok.mutate(); }}>
              <input value={tokName} onChange={(e) => setTokName(e.target.value)} placeholder="Name, z. B. Kurzbefehle iPhone" aria-label="Name des Schlüssels" maxLength={60} />
              <button className="btn" type="submit"><KeyRound size={18} /> Erzeugen</button>
            </form>
            {newToken && (
              <div className="note">
                <b>Nur jetzt sichtbar – bitte sicher speichern:</b>
                <div className="secret" style={{ marginTop: 6 }}>{newToken}</div>
                <p className="hint" style={{ margin: '6px 0 0' }}>Verwendung: <code>Authorization: Bearer …</code> – siehe docs/API.md</p>
              </div>
            )}
          </>
        )}
      </Card>
      <button className="btn danger logout" data-testid="logout" onClick={() => logout.mutate()}><LogOut size={18} /> Abmelden</button>
    </>
  );
}
