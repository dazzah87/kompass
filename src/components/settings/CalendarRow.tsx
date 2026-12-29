import { useId, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { plain } from '../../../shared/problems';
import { PROVIDER_INFO } from '../../../shared/providers';
import type { CalendarSource } from '../../../shared/types';
import { api } from '../../api';
import { fmt } from '../../lib/date';
import { Switch } from '../ui';
import { useUndo } from '../../useUndo';
import { CalendarEdit } from './CalendarEdit';

/** Ein verknuepftes Kalender-Konto: Anbieter, Status, an/aus, bearbeiten (Name, Link, entfernen); Beispieldaten nur entfernen; `below` = Zeile darunter (z. B. „Für wen?“),
 *  eingeklappt – der blaue Pfeil neben der Uhrzeit klappt sie auf (spart Platz) */
export function CalendarRow({ c, extra, below }: { c: CalendarSource; extra?: ReactNode; below?: ReactNode }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
  const upd = useMutation({ mutationFn: (enabled: boolean) => api.updateCalendar(c.id, { enabled }), onSuccess: refresh });
  const undo = useUndo();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const editable = c.provider !== 'demo';
  const belowId = useId();
  const remove = () => undo.later(`cal:${c.id}`, `„${c.account || c.name}“ entfernt`, () => api.deleteCalendar(c.id).then(refresh));
  if (undo.hidden(`cal:${c.id}`)) return null;
  const status = `${editable ? PROVIDER_INFO[c.provider].label : 'Zum Ausprobieren'}${c.lastSync ? ` · aktualisiert ${fmt(new Date(c.lastSync), 'HH:mm')}` : ''}`;
  const cut = status.lastIndexOf(' ') + 1; // Pfeil bleibt beim letzten Wort, auch wenn die Zeile umbricht
  const joined = (below && open) || editing;
  const row = (
    <div className={joined ? 'cal-acc joined' : 'cal-acc'}>
      <span className={`prov ${c.provider}`}>
        {c.provider === 'ics' ? <CalendarDays size={16} aria-hidden /> : PROVIDER_INFO[c.provider].short}
      </span>
      <div className="grow">
        <b className="ellipsis">{c.account || c.name}</b>
        {below ? (
          <button
            className="hint cal-more"
            aria-expanded={open}
            aria-controls={belowId}
            aria-label={`${status} · Für wen?`}
            onClick={() => setOpen(!open)}
          >
            {status.slice(0, cut)}
            <span className="cal-more-end">
              {status.slice(cut)}
              <ChevronDown size={20} className={open ? 'cal-more-ico open' : 'cal-more-ico'} aria-hidden />
            </span>
          </button>
        ) : (
          <span className="hint">{status}</span>
        )}
        {c.lastError && (
          <span className="hint err-text">
            <AlertTriangle size={14} className="err-ico" aria-hidden /> {plain(c.lastError, c.lastErrorKind)}
          </span>
        )}
      </div>
      {extra}
      <Switch on={c.enabled} onChange={(v) => upd.mutate(v)} label={`${c.account || c.name} anzeigen`} />
      {/* Stift statt Mülleimer: Entfernen steckt im Bearbeiten (Zeile bleibt am iPhone breit genug für den Namen) */}
      {editable ? (
        <button
          className="btn ghost icon sm-icon"
          aria-label={`${c.account || c.name} bearbeiten`}
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          <Pencil size={16} />
        </button>
      ) : (
        <button className="btn ghost icon sm-icon" aria-label="Entfernen" onClick={remove}>
          <Trash2 size={16} />
        </button>
      )}
    </div>
  );
  const edit = editing && <CalendarEdit c={c} onDone={() => setEditing(false)} onRemove={remove} />;
  return below || editing ? (
    <div className="cal-acc-box">
      {row}
      {edit}
      {open && !editing && <div id={belowId}>{below}</div>}
    </div>
  ) : (
    row
  );
}
