import { memberLabel } from '../../../shared/initial';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import type { Role, User } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { dayKey, fmt } from '../../lib/date';
import { kidLoginWarning } from '../../../shared/kidday';
import { Avatar, Modal, Field } from '../ui';
import { WarnNote } from '../overlays';
import { Card, ROLE_LABEL } from './common';
import { errMsg } from '../../lib/mutationErrors';
import { useUndo } from '../../useUndo';

/** Logins verwalten (nur Superadmin). `presetMember`: "Login anlegen" aus einer Personen-Karte. */
export function UsersSettings({ presetMember }: { presetMember?: string | null }) {
  const { members, me } = useApp();
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: api.users });
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] }).then(() => qc.invalidateQueries({ queryKey: ['members'] }));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const onError = (e: unknown) => setMsg({ ok: false, text: errMsg(e) });
  const upd = useMutation({
    meta: { errorShown: true },
    mutationFn: (v: { id: string; p: Parameters<typeof api.updateUser>[1] }) => api.updateUser(v.id, v.p),
    onSuccess: () => void refresh(),
    onError,
  });
  const undo = useUndo();
  const removeLater = (id: string, text: string) => undo.later(`user:${id}`, text, () => api.deleteUser(id).then(refresh, onError));
  const revoke = useMutation({
    meta: { errorShown: true },
    mutationFn: api.revokeUser,
    // eigenes Login: auch dieses Gerät ist abgemeldet ⇒ alles neu laden, dann erscheint die Anmeldung
    onSuccess: (_r, id) =>
      id === me.id ? void qc.invalidateQueries() : setMsg({ ok: true, text: 'Alle Geräte dieses Kontos wurden abgemeldet.' }),
    onError,
  });
  const empty = { username: '', displayName: '', role: 'member' as Role, password: '', memberId: '' };
  const [f, setF] = useState(empty);
  useEffect(() => {
    const m = members.find((x) => x.id === presetMember);
    if (m) setF({ ...empty, memberId: m.id, displayName: m.name, username: m.name.toLowerCase().replace(/[^a-z0-9._-]/g, '') });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur wenn eine Person vorgewaehlt wird
  }, [presetMember]);
  const add = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.addUser({ ...f, memberId: f.memberId || null, createPerson: f.role !== 'display' }),
    onSuccess: () => {
      setF(empty);
      setMsg({ ok: true, text: 'Login angelegt. Beim ersten Anmelden führt ein Assistent durch Farbe und Kalender.' });
      void refresh();
    },
    onError,
  });
  const [pwFor, setPwFor] = useState<User | null>(null);
  const [newPw, setNewPw] = useState('');
  const resetPw = () => {
    if (!pwFor) return;
    const u = pwFor;
    upd.mutate(
      { id: u.id, p: { password: newPw } },
      { onSuccess: () => setMsg({ ok: true, text: `Passwort für ${u.displayName} gesetzt, alle Geräte abgemeldet.` }) },
    );
    setPwFor(null);
    setNewPw('');
  };
  const withoutLogin = members.filter((m) => !users.data?.some((u) => u.memberId === m.id));
  const picked = withoutLogin.find((m) => m.id === f.memberId);
  const kidWarn = kidLoginWarning(picked, f.role, dayKey(new Date()));

  return (
    <>
      <Card title="Logins">
        {msg && <div className={`note ${msg.ok ? 'ok' : 'err'}`}>{msg.text}</div>}
        {(users.data ?? [])
          .filter((u) => !undo.hidden(`user:${u.id}`))
          .map((u) => {
            const m = members.find((x) => x.id === u.memberId);
            return (
              <div className="list-item u-wrap" key={u.id}>
                <div className="grow user-info">
                  <b>
                    {m && (
                      <>
                        <Avatar member={m} size={22} />{' '}
                      </>
                    )}
                    {u.displayName} {u.id === me.id && <span className="muted">(du)</span>}
                  </b>
                  <span className="hint">
                    @{u.username}
                    {u.lastLoginAt ? ` · zuletzt ${fmt(new Date(u.lastLoginAt), 'd. MMM')}` : ' · noch nie angemeldet'}
                  </span>
                </div>
                <select
                  className="inline-input"
                  value={u.role}
                  aria-label="Rolle"
                  onChange={(e) => upd.mutate({ id: u.id, p: { role: e.target.value as Role } })}
                >
                  {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <button className="btn ghost sm" onClick={() => setPwFor(u)}>
                  Passwort
                </button>
                <button className="btn ghost sm" onClick={() => revoke.mutate(u.id)}>
                  Abmelden
                </button>
                {u.id !== me.id && (
                  <button
                    className="btn ghost icon"
                    aria-label="Löschen"
                    onClick={() => removeLater(u.id, `Login ${u.displayName} gelöscht (Person bleibt)`)}
                  >
                    <Trash2 size={20} />
                  </button>
                )}
              </div>
            );
          })}
      </Card>
      {pwFor && (
        <Modal
          title={`Neues Passwort für ${pwFor.displayName}`}
          onClose={() => {
            setPwFor(null);
            setNewPw('');
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              resetPw();
            }}
          >
            <Field label="Neues Passwort (min. 10 Zeichen)">
              <input type="password" autoComplete="new-password" autoFocus value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            </Field>
            <div className="row sp">
              <span className="hint">Alle Geräte dieses Logins werden abgemeldet.</span>
              <button className="btn" type="submit" disabled={newPw.length < 10}>
                Setzen
              </button>
            </div>
          </form>
        </Modal>
      )}
      <Card
        title="Neues Login"
        hint={
          <>
            Rolle <b>Elternteil</b> für Eltern, <b>Wand-iPad</b> fürs iPad an der Wand (Kinder dürfen abhaken und „Mein Tag“ benutzen, alles
            andere nach Eltern-PIN – Reiter „Kinder“).
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <div className="field-row u-cols-2">
            <Field label="Benutzername">
              <input
                value={f.username}
                onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })}
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="z. B. nutzer1"
              />
            </Field>
            <Field label="Anzeigename">
              <input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} placeholder="z. B. Nutzer 1" />
            </Field>
          </div>
          <div className="field-row u-cols-2">
            <Field label="Rolle">
              <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
                {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Person">
              <select value={f.memberId} onChange={(e) => setF({ ...f, memberId: e.target.value })} disabled={f.role === 'display'}>
                <option value="">Neue Person anlegen</option>
                {withoutLogin.map((m) => (
                  <option key={m.id} value={m.id}>
                    {memberLabel(m)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {kidWarn && picked && (
            <WarnNote alert testId="kid-login-warn" title={`${picked.name} bekommt damit Elternrechte.`}>
              {picked.name} zählt als Kind, ein Login hat aber immer Elternrechte: Eltern-PIN und alle Einstellungen ließen sich ändern,
              Sterne gibt es keine mehr. Für Kinder besser das Wand-iPad nutzen.
            </WarnNote>
          )}
          <Field label="Startpasswort (min. 10 Zeichen)">
            <input
              type="password"
              autoComplete="new-password"
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
            />
          </Field>
          <button className="btn" type="submit" disabled={!f.username || f.password.length < 10 || add.isPending}>
            Login anlegen
          </button>
        </form>
      </Card>
    </>
  );
}
