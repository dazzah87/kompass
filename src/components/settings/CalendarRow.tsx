import type { ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { PROVIDER_INFO } from '../../../shared/providers';
import type { CalendarSource } from '../../../shared/types';
import { api } from '../../api';
import { fmt } from '../../lib/date';
import { Switch } from '../ui';

/** Ein verknuepftes Kalender-Konto: Anbieter, Status, an/aus, entfernen */
export function CalendarRow({ c, extra }: { c: CalendarSource; extra?: ReactNode }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
  const upd = useMutation({ mutationFn: (enabled: boolean) => api.updateCalendar(c.id, { enabled }), onSuccess: refresh });
  const del = useMutation({ mutationFn: () => api.deleteCalendar(c.id), onSuccess: refresh });
  return (
    <div className="cal-acc">
      <span className={`prov ${c.provider}`}>{PROVIDER_INFO[c.provider].short}</span>
      <div className="grow">
        <b className="ellipsis">{c.account || c.name}</b>
        <span className="hint">{PROVIDER_INFO[c.provider].label}{c.lastSync && ` · aktualisiert ${fmt(new Date(c.lastSync), 'HH:mm')}`}</span>
        {c.lastError && <span className="hint err-text">⚠ {c.lastError}</span>}
      </div>
      {extra}
      <Switch on={c.enabled} onChange={(v) => upd.mutate(v)} label="Anzeigen" />
      <button className="btn ghost icon sm-icon" aria-label="Entfernen" onClick={() => confirm(`„${c.account || c.name}“ entfernen?`) && del.mutate()}><Trash2 size={17} /></button>
    </div>
  );
}
