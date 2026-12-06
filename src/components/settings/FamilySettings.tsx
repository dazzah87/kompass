import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars } from '../../hooks';
import { CalendarAccounts } from './CalendarAccounts';
import { CalendarRow } from './CalendarRow';
import { Card } from './common';
import { PersonCard } from './PersonCard';

/** Reiter „Familie“: Personen (auch Kinder ohne Login) mit ihren Kalendern, Familienkalender. Feiertage: Reiter „Kalender“. */
export function FamilySettings({ onCreateLogin }: { onCreateLogin: (memberId: string) => void }) {
  const { members, isAdmin } = useApp();
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: api.users, enabled: isAdmin });
  const [name, setName] = useState('');
  const add = useMutation({ mutationFn: () => api.addMember({ name: name.trim(), emoji: '🧒', color: '' }), onSuccess: () => { setName(''); void qc.invalidateQueries({ queryKey: ['members'] }); } });
  const refresh = useMutation({ mutationFn: api.refreshCalendars, onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }) });
  const cals = useCalendars();
  const loginOf = (id: string) => users.data?.find((u) => u.memberId === id)?.username;
  return (
    <>
    <Card title="Familie" hint="Tippe auf eine Person: Kalender verbinden (Gmail, Outlook/Hotmail, iCloud), Foto und Farbe. Ihre Termine erscheinen in ihrer Farbe.">
      {members.map((m) => <PersonCard key={m.id} m={m} login={loginOf(m.id)} onCreateLogin={() => onCreateLogin(m.id)} />)}
      {members.length < 10 && (
        <form className="addbar" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(); }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Person hinzufügen, z. B. ein Kind ohne E-Mail …" aria-label="Name der neuen Person" maxLength={30} />
          <button className="btn icon" type="submit" aria-label="Hinzufügen"><Plus size={20} /></button>
        </form>
      )}
    </Card>
    <Card title="Kalender für die ganze Familie" hint="Zum Beispiel Schul- oder Vereinskalender. Alle sehen sie – grau oder, wenn du Personen wählst, in der Farbe der ersten.">
      {/* Beispieldaten: hier ein-/ausschalten oder entfernen */}
      {(cals.data ?? []).filter((c) => c.provider === 'demo').map((c) => <CalendarRow key={c.id} c={c} />)}
      <CalendarAccounts memberId={null} />
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn ghost sm" onClick={() => refresh.mutate()}>Jetzt neu abgleichen</button>
        <span className="hint">„Beispieldaten“ oben ausschalten, sobald echte Kalender verbunden sind.</span>
      </div>
    </Card>
    </>
  );
}
