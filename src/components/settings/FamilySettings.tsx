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
      <Card title="Personen" hint="Antippen, um Name, Geburtstag, Foto und Farbe zu ändern.">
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
              placeholder="Name der neuen Person"
              aria-label="Name der neuen Person"
              maxLength={30}
            />
            <button className="btn" type="submit" disabled={!name.trim() || add.isPending}>
              <Plus size={20} /> Hinzufügen
            </button>
          </form>
        )}
      </Card>
      <FamilyColor />
    </>
  );
}
