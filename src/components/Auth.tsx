import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CompassMark } from './CompassMark';
import { ApiError, api } from '../api';

const msg = (e: unknown) => {
  if (!(e instanceof ApiError)) return 'Server nicht erreichbar';
  if (e.status === 429) return `Zu viele Versuche – bitte ${(e.data as { retryAfter?: number })?.retryAfter ?? 60} Sek. warten.`;
  return e.message;
};

export function LoginScreen() {
  const qc = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({ mutationFn: () => api.login(username.trim().toLowerCase(), password), onSuccess: () => qc.invalidateQueries() });
  return (
    <div className="auth">
      <form onSubmit={(e) => { e.preventDefault(); login.mutate(); }}>
        <div className="logo"><CompassMark size={56} /></div>
        <h1>Anmelden</h1>
        <p className="hint" style={{ marginTop: 0 }}>Familien-Dashboard</p>
        <div className="field"><label htmlFor="u">Benutzername</label>
          <input id="u" autoComplete="username" autoCapitalize="none" autoCorrect="off" value={username} onChange={(e) => setUsername(e.target.value)} /></div>
        <div className="field"><label htmlFor="p">Passwort</label>
          <input id="p" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {login.isError && <div className="note err">{msg(login.error)}</div>}
        <button className="btn" style={{ width: '100%' }} type="submit" disabled={!username || !password || login.isPending}>Anmelden</button>
      </form>
    </div>
  );
}

export function SetupScreen() {
  const qc = useQueryClient();
  const [f, setF] = useState({ setupCode: '', username: 'admin', displayName: '', password: '', repeat: '' });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const setup = useMutation({ mutationFn: () => api.setup(f), onSuccess: () => qc.invalidateQueries() });
  const mismatch = f.repeat.length > 0 && f.password !== f.repeat;
  return (
    <div className="auth">
      <form onSubmit={(e) => { e.preventDefault(); if (!mismatch) setup.mutate(); }}>
        <div className="logo"><CompassMark size={56} /></div>
        <h1>Willkommen 👋</h1>
        <p className="hint" style={{ marginTop: 0 }}>Lege das <b>Superadmin-Konto</b> an. Den Einrichtungscode findest du in der Ausgabe des Servers (Terminal / Docker-Log).</p>
        <div className="field"><label>Einrichtungscode</label><input value={f.setupCode} onChange={(e) => set({ setupCode: e.target.value })} autoCapitalize="characters" autoCorrect="off" /></div>
        <div className="field"><label>Benutzername</label><input value={f.username} onChange={(e) => set({ username: e.target.value.toLowerCase() })} autoCapitalize="none" autoComplete="username" /></div>
        <div className="field"><label>Anzeigename</label><input value={f.displayName} onChange={(e) => set({ displayName: e.target.value })} placeholder="z. B. Admin" /></div>
        <div className="field"><label>Passwort (min. 10 Zeichen)</label><input type="password" autoComplete="new-password" value={f.password} onChange={(e) => set({ password: e.target.value })} /></div>
        <div className="field"><label>Passwort wiederholen</label><input type="password" autoComplete="new-password" value={f.repeat} onChange={(e) => set({ repeat: e.target.value })} /></div>
        {mismatch && <div className="note err">Passwörter stimmen nicht überein</div>}
        {setup.isError && <div className="note err">{msg(setup.error)}</div>}
        <button className="btn" style={{ width: '100%' }} type="submit" disabled={!f.setupCode || f.password.length < 10 || mismatch || setup.isPending}>Konto anlegen</button>
      </form>
    </div>
  );
}
