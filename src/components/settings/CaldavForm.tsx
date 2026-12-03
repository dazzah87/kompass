import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { errMsg } from './common';

/** iCloud (oder anderer CalDAV-Server): Apple-ID + app-spezifisches Passwort */
export function CaldavForm({ memberId, icloud, onDone }: { memberId: string | null; icloud: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const add = useMutation({
    mutationFn: () => api.connectCaldav({ memberId, email: email.trim(), password: password.trim(), serverUrl: icloud ? undefined : serverUrl.trim() }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['sync'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] })); onDone(); },
  });
  const ready = email.includes('@') && password.length >= 4 && (icloud || serverUrl.startsWith('https://'));

  return (
    <form className="note form-box" onSubmit={(e) => { e.preventDefault(); if (ready) add.mutate(); }}>
      {icloud ? (
        <p className="hint">
          Apple verlangt ein <b>app-spezifisches Passwort</b> (nicht das normale): <a href="https://account.apple.com" target="_blank" rel="noreferrer">account.apple.com</a> →
          Anmelden und Sicherheit → App-spezifische Passwörter → „+“ → Name „Kompass“ → Passwort kopieren.
        </p>
      ) : (
        <div className="field"><label>CalDAV-Server</label>
          <input value={serverUrl} onChange={(e) => setServerUrl(e.target.value)} placeholder="https://cloud.example.org/remote.php/dav" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </div>
      )}
      <div className="field"><label>{icloud ? 'Apple-ID (E-Mail)' : 'Benutzername / E-Mail'}</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} autoCapitalize="none" autoCorrect="off" inputMode="email" maxLength={120} autoComplete="off" />
      </div>
      <div className="field"><label>{icloud ? 'App-spezifisches Passwort' : 'Passwort / App-Passwort'}</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={icloud ? 'xxxx-xxxx-xxxx-xxxx' : ''} autoComplete="new-password" maxLength={200} />
      </div>
      {add.error && <div className="note err">{errMsg(add.error)}</div>}
      <div className="row">
        <button className="btn sm" type="submit" disabled={!ready || add.isPending}>{add.isPending ? 'Verbinde …' : 'Verbinden'}</button>
        <button className="btn ghost sm" type="button" onClick={onDone}>Abbrechen</button>
      </div>
    </form>
  );
}
