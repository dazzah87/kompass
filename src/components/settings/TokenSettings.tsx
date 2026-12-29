// Reiter „Verwaltung“: API-Schluessel fuer iOS-App und Kurzbefehle (frueher unter Konto hinter „Erweitert“).
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { api } from '../../api';
import { Card } from './common';
import { errMsg } from '../../lib/mutationErrors';

export function TokenSettings() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const tok = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.createToken(name || 'API-Token'),
    onSuccess: (r) => {
      setToken(r.token);
      setName('');
      void qc.invalidateQueries({ queryKey: ['sessions'] });
    },
  });
  return (
    <Card
      title="API-Schlüssel"
      hint="Für die iOS-App und Kurzbefehle, gilt für dein Login."
      info="Entfernen kannst du einen Schlüssel unter „Konto“ bei den angemeldeten Geräten."
    >
      <form
        className="addbar u-mt-0"
        onSubmit={(e) => {
          e.preventDefault();
          tok.mutate();
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name, z. B. Kurzbefehle iPhone"
          aria-label="Name des Schlüssels"
          maxLength={60}
        />
        <button className="btn" type="submit">
          <KeyRound size={20} /> Erzeugen
        </button>
      </form>
      {tok.isError && (
        <div className="note err" role="alert">
          {errMsg(tok.error)}
        </div>
      )}
      {token && (
        <div className="note">
          <b>Nur jetzt sichtbar, bitte sicher speichern:</b>
          <div className="secret u-mt-3">{token}</div>
          <p className="hint u-mt-3 u-mb-0">
            Bei jeder Anfrage mitschicken: <code>Authorization: Bearer …</code> Anleitung: docs/API.md
          </p>
        </div>
      )}
    </Card>
  );
}
