import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { Card } from './common';
import { FamilyColor } from './FamilyColor';
import { FamilyName } from './FamilyName';
import { PersonCard } from './PersonCard';

/** Reiter „Familie“: Familienname, Personen (auch Kinder ohne Login) – Name, Geburtstag, Foto, Farbe, Login – und die Farbe für „Alle“. Kalender verbinden: Reiter „Kalender“. */
export function FamilySettings({ onCreateLogin }: { onCreateLogin: (memberId: string) => void }) {
  const { members, isAdmin } = useApp();
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: api.users, enabled: isAdmin });
  const [name, setName] = useState('');
  const add = useMutation({
    mutationFn: () => api.addMember({ name: name.trim(), emoji: '🧒', color: '' }),
    onSuccess: () => {
      setName('');
      void qc.invalidateQueries({ queryKey: ['members'] });
    },
  });
  const loginOf = (id: string) => users.data?.find((u) => u.memberId === id)?.username;
  return (
    <>
      <FamilyName />
      <Card
        title="Personen"
        hint="Tippe auf eine Person: Name, Geburtstag, Foto und Lieblingsfarbe. Kalender verbindest du unter „Kalender“."
      >
        {members.map((m) => (
          <PersonCard key={m.id} m={m} login={loginOf(m.id)} onCreateLogin={() => onCreateLogin(m.id)} />
        ))}
        {members.length < 10 && (
          <form
            className="addbar"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) add.mutate();
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Person hinzufügen, z. B. ein Kind ohne E-Mail …"
              aria-label="Name der neuen Person"
              maxLength={30}
            />
            <button className="btn icon" type="submit" aria-label="Hinzufügen">
              <Plus size={20} />
            </button>
          </form>
        )}
      </Card>
      <FamilyColor />
    </>
  );
}
