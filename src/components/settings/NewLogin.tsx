// Einstellungen → Verwaltung: neues Login anlegen (Formular klappt erst bei „Anlegen“ auf).
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { memberLabel } from '../../../shared/initial';
import { kidLoginWarning } from '../../../shared/kidday';
import type { Role, User } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { dayKey } from '../../lib/date';
import { errMsg } from '../../lib/mutationErrors';
import { WarnNote } from '../overlays';
import { Reveal } from '../Reveal';
import { Field } from '../ui';
import { Card, ROLE_LABEL } from './common';

const EMPTY = { username: '', displayName: '', role: 'member' as Role, password: '', memberId: '' };

/** `presetMember`: „Login anlegen“ aus einer Personen-Karte – Formular offen und mit dieser Person ausgefüllt */
export function NewLogin({
  presetMember,
  users,
  onDone,
}: {
  presetMember?: string | null;
  users: User[] | undefined;
  onDone: () => Promise<unknown>;
}) {
  const { members } = useApp();
  const preset = members.find((m) => m.id === presetMember);
  const [open, setOpen] = useState(!!preset);
  const [f, setF] = useState(
    preset
      ? { ...EMPTY, memberId: preset.id, displayName: preset.name, username: preset.name.toLowerCase().replace(/[^a-z0-9._-]/g, '') }
      : EMPTY,
  );
  const add = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.addUser({ ...f, memberId: f.memberId || null, createPerson: f.role !== 'display' }),
    onSuccess: () => {
      setF(EMPTY);
      setOpen(false);
      void onDone();
    },
  });
  const withoutLogin = members.filter((m) => !users?.some((u) => u.memberId === m.id));
  const picked = withoutLogin.find((m) => m.id === f.memberId);
  const kidWarn = kidLoginWarning(picked, f.role, dayKey(new Date()));
  return (
    <Card
      title="Neues Login"
      hint="Für ein Elternteil oder das iPad an der Wand."
      info="Mit der Rolle „Wand-iPad“ dürfen Kinder abhaken und „Mein Tag“ benutzen. Alles andere geht dort nur mit der Eltern-PIN (Reiter „Kinder“)."
      action={
        <button className="btn ghost sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Abbrechen' : 'Anlegen'}
        </button>
      }
    >
      <Reveal open={open}>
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
      </Reveal>
      {add.isError && (
        <div className="note err" role="alert">
          {errMsg(add.error)}
        </div>
      )}
      {add.isSuccess && !open && (
        <div className="note ok" role="status">
          Login angelegt. Beim ersten Anmelden führt ein Assistent durch Farbe und Kalender.
        </div>
      )}
    </Card>
  );
}
