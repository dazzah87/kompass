import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CompassMark } from './CompassMark';
import { ApiError, api } from '../api';
import { APP_NAME } from '../../shared/app';
import { PROFILE_INFO, SETUP_PROFILES, type SetupProfile } from '../../shared/setupProfiles';
import { Field } from './ui';
import { REACH_HINT } from '../lib/contact';
import { SlideMark } from './SlideMark';

const msg = (e: unknown) => {
  if (!(e instanceof ApiError)) return `Server nicht erreichbar. ${REACH_HINT}`;
  if (e.status === 429) return `Zu viele Versuche – bitte ${(e.data as { retryAfter?: number })?.retryAfter ?? 60} Sek. warten.`;
  return e.message;
};

export function LoginScreen() {
  const qc = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.login(username.trim().toLowerCase(), password),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <div className="auth">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate();
        }}
      >
        <div className="logo">
          <CompassMark size={56} />
        </div>
        <h1 className="u-mb-8">Bei {APP_NAME} anmelden</h1>
        <div className="field">
          <label htmlFor="u">Benutzername</label>
          <input
            id="u"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="p">Passwort</label>
          <input id="p" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {login.isError && (
          <div className="note err" role="alert">
            {msg(login.error)}
          </div>
        )}
        <button className="btn u-full" type="submit" disabled={!username || !password || login.isPending}>
          Anmelden
        </button>
      </form>
    </div>
  );
}

export function SetupScreen() {
  const qc = useQueryClient();
  const [f, setF] = useState({
    setupCode: '',
    username: 'admin',
    displayName: '',
    password: '',
    repeat: '',
    profile: 'school' as SetupProfile,
  });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const setup = useMutation({
    meta: { errorShown: true },
    mutationFn: () =>
      api.setup({ setupCode: f.setupCode, username: f.username, displayName: f.displayName, password: f.password, profile: f.profile }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const mismatch = f.repeat.length > 0 && f.password !== f.repeat;
  return (
    <div className="auth">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!mismatch) setup.mutate();
        }}
      >
        <div className="logo">
          <CompassMark size={56} />
        </div>
        <h1>Willkommen 👋</h1>
        <p className="hint u-mt-0">
          Lege das <b>Verwalter-Konto</b> an. Den Einrichtungscode findest du in der Ausgabe des Servers (Terminal / Dienst-Protokoll).
        </p>
        <Field label="Einrichtungscode">
          <input value={f.setupCode} onChange={(e) => set({ setupCode: e.target.value })} autoCapitalize="characters" autoCorrect="off" />
        </Field>
        <Field label="Benutzername">
          <input
            value={f.username}
            onChange={(e) => set({ username: e.target.value.toLowerCase() })}
            autoCapitalize="none"
            autoComplete="username"
          />
        </Field>
        <Field label="Anzeigename">
          <input value={f.displayName} onChange={(e) => set({ displayName: e.target.value })} placeholder="z. B. Admin" />
        </Field>
        <Field label="Passwort (min. 10 Zeichen)">
          <input type="password" autoComplete="new-password" value={f.password} onChange={(e) => set({ password: e.target.value })} />
        </Field>
        <Field label="Passwort wiederholen">
          <input type="password" autoComplete="new-password" value={f.repeat} onChange={(e) => set({ repeat: e.target.value })} />
        </Field>
        {mismatch && (
          <div className="note err" role="alert">
            Passwörter stimmen nicht überein
          </div>
        )}
        <div className="field">
          <span className="field-label" id="setup-profile">
            Wofür nutzt ihr Kompass?
          </span>
          <SlideMark className="seg setup-profiles" role="radiogroup" aria-labelledby="setup-profile">
            {SETUP_PROFILES.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={f.profile === p}
                className={f.profile === p ? 'on' : ''}
                onClick={() => set({ profile: p })}
              >
                {PROFILE_INFO[p].title}
              </button>
            ))}
          </SlideMark>
          <p className="hint u-mb-0" data-testid="setup-profile-hint">
            {PROFILE_INFO[f.profile].hint} Später änderbar unter Einstellungen → Funktionen.
          </p>
        </div>
        {setup.isError && (
          <div className="note err" role="alert">
            {msg(setup.error)}
          </div>
        )}
        <button className="btn u-full" type="submit" disabled={!f.setupCode || f.password.length < 10 || mismatch || setup.isPending}>
          Konto anlegen
        </button>
      </form>
    </div>
  );
}
