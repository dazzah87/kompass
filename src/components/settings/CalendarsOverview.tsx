import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { Face, cssVars } from '../ui';
import { CalendarAccounts } from './CalendarAccounts';
import { Card, errMsg } from './common';

/** Alle Kalender nach Person: hier verbindet man Gmail, Outlook/Hotmail, iCloud – fuer sich und fuer jedes Familienmitglied. */
export function CalendarsOverview() {
  const { members } = useApp();
  const qc = useQueryClient();
  const [err, setErr] = useState('');
  const refresh = useMutation({ mutationFn: api.refreshCalendars, onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }) });
  // Link-Kalender einer anderen Person zuordnen
  const move = useMutation({
    mutationFn: (v: { id: string; memberId: string | null }) => api.updateCalendar(v.id, { memberId: v.memberId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] })),
    onMutate: () => setErr(''),
    onError: (e) => setErr(errMsg(e)),
  });
  const owners = [...members.map((m) => ({ id: m.id as string | null, name: m.name, color: m.color, face: <Face member={m} /> })),
    { id: null, name: 'Ganze Familie', color: 'var(--family)', face: <Users size={20} /> }];

  return (
    <Card title="Kalender verbinden" hint="Pro Person bis zu 5 Konten: Gmail, Outlook/Hotmail, iCloud oder ein Kalender-Link. Termine erscheinen in der Farbe der Person.">
      {err && <div className="note err">{err}</div>}
      {owners.map((o) => (
        <section key={o.id ?? 'family'} className="cal-owner">
          <h3><span className="avatar" style={cssVars({ '--s': '30px', '--c': o.color })}>{o.face}</span>{o.name}</h3>
          <CalendarAccounts memberId={o.id} onMove={(id, memberId) => move.mutate({ id, memberId })} />
        </section>
      ))}
      <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => refresh.mutate()}>Jetzt neu abgleichen</button>
      <p className="hint" style={{ marginBottom: 0 }}>Die Beispieldaten (bei „Ganze Familie“) kannst du ausschalten, sobald echte Kalender verbunden sind.</p>
    </Card>
  );
}
