// Reiter „Verwaltung“: API-Schluessel fuer iOS-App und Kurzbefehle (frueher unter Konto hinter „Erweitert“).
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { api } from '../../api';
import { Card, errMsg } from './common';

export function TokenSettings() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const tok = useMutation({
    mutationFn: () => api.createToken(name || 'API-Token'),
    onSuccess: (r) => { setToken(r.token); setName(''); void qc.invalidateQueries({ queryKey: ['sessions'] }); },
  });
  return (
    <Card title="API-Schlüssel" hint="Für die iOS-App und Kurzbefehle; gilt für dein Login. Entfernen unter Konto → Angemeldete Geräte (🔑).">
      <form className="addbar" style={{ marginTop: 0 }} onSubmit={(e) => { e.preventDefault(); tok.mutate(); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. Kurzbefehle iPhone" aria-label="Name des Schlüssels" maxLength={60} />
        <button className="btn" type="submit"><KeyRound size={18} /> Erzeugen</button>
      </form>
      {tok.isError && <div className="note err">{errMsg(tok.error)}</div>}
      {token && (
        <div className="note">
          <b>Nur jetzt sichtbar – bitte sicher speichern:</b>
          <div className="secret" style={{ marginTop: 6 }}>{token}</div>
          <p className="hint" style={{ margin: '6px 0 0' }}>Verwendung: <code>Authorization: Bearer …</code> – siehe docs/API.md</p>
        </div>
      )}
    </Card>
  );
}
