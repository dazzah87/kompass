import type { ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { PROVIDER_INFO } from '../../../shared/providers';
import type { CalendarSource } from '../../../shared/types';
import { api } from '../../api';
import { fmt } from '../../lib/date';
import { Switch } from '../ui';
import { useUndo } from '../../useUndo';

/** Ein verknuepftes Kalender-Konto: Anbieter, Status, an/aus, entfernen; `below` = Zeile darunter (z. B. „Für wen?“) */
export function CalendarRow({ c, extra, below }: { c: CalendarSource; extra?: ReactNode; below?: ReactNode }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
  const upd = useMutation({ mutationFn: (enabled: boolean) => api.updateCalendar(c.id, { enabled }), onSuccess: refresh });
  const undo = useUndo();
  const remove = () => undo.later(`cal:${c.id}`, `„${c.account || c.name}“ entfernt`, () => api.deleteCalendar(c.id).then(refresh));
  if (undo.hidden(`cal:${c.id}`)) return null;
  const row = (
    <div className={below ? 'cal-acc joined' : 'cal-acc'}>
      <span className={`prov ${c.provider}`}>{PROVIDER_INFO[c.provider].short}</span>
      <div className="grow">
        <b className="ellipsis">{c.account || c.name}</b>
        <span className="hint">{PROVIDER_INFO[c.provider].label}{c.lastSync && ` · aktualisiert ${fmt(new Date(c.lastSync), 'HH:mm')}`}</span>
        {c.lastError && <span className="hint err-text">⚠ {c.lastError}</span>}
      </div>
      {extra}
      <Switch on={c.enabled} onChange={(v) => upd.mutate(v)} label="Anzeigen" />
      <button className="btn ghost icon sm-icon" aria-label="Entfernen" onClick={remove}><Trash2 size={17} /></button>
    </div>
  );
  return below ? <div className="cal-acc-box">{row}{below}</div> : row;
}
