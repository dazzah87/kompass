import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useCalendars } from '../../hooks';
import { CalendarRow } from './CalendarAccounts';
import { Card, errMsg } from './common';

/** Alle verknuepften Kalender auf einen Blick, mit Zuordnung zu Personen */
export function CalendarsOverview() {
  const { members } = useApp();
  const qc = useQueryClient();
  const cals = useCalendars();
  const [err, setErr] = useState('');
  const move = useMutation({
    mutationFn: (v: { id: string; memberId: string | null }) => api.updateCalendar(v.id, { memberId: v.memberId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] })),
    onMutate: () => setErr(''),
    onError: (e) => setErr(errMsg(e)),
  });
  const refresh = useMutation({ mutationFn: api.refreshCalendars, onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }) });
  return (
    <Card title="Alle Kalender" hint="Neue Konten verknüpfst du bei der jeweiligen Person (Tab „Familie“). Abgleich alle 5 Minuten.">
      {err && <div className="note err">{err}</div>}
      {(cals.data ?? []).map((c) => (
        <CalendarRow key={c.id} c={c} extra={
          <select className="inline-input" aria-label="Person" value={c.memberId ?? ''} style={{ maxWidth: 130 }}
            onChange={(e) => move.mutate({ id: c.id, memberId: e.target.value || null })}>
            <option value="">Familie</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.emoji} {m.name}</option>)}
          </select>
        } />
      ))}
      <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => refresh.mutate()}>Jetzt neu abgleichen</button>
      <p className="hint" style={{ marginBottom: 0 }}>Die Beispieldaten kannst du ausschalten, sobald echte Kalender verbunden sind.</p>
    </Card>
  );
}
