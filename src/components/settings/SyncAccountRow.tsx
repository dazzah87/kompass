import { useState } from 'react';
import { plain } from '../../../shared/problems';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronDown, ChevronUp, LogIn, RefreshCw, Trash2 } from 'lucide-react';
import type { SyncAccount } from '../../../shared/types';
import { api } from '../../api';
import { fmt } from '../../lib/date';
import { PROVIDER_NAME } from '../../lib/targets';
import { Switch, Field } from '../ui';
import { errMsg } from '../../lib/mutationErrors';
import { useUndo } from '../../useUndo';

const CLS = { google: ['google', 'G'], microsoft: ['outlook', 'O'], caldav: ['icloud', 'iC'] } as const;

/** Verbundenes Konto (lesen + schreiben): Kalender an/aus, Ziel-Kalender, neu anmelden, trennen */
export function SyncAccountRow({ a }: { a: SyncAccount }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(Boolean(a.lastError));
  const refresh = () => qc.invalidateQueries({ queryKey: ['sync'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
  const upd = useMutation({
    mutationFn: (b: Parameters<typeof api.updateSyncAccount>[1]) => api.updateSyncAccount(a.id, b),
    onSuccess: refresh,
  });
  const reload = useMutation({ meta: { errorShown: true }, mutationFn: () => api.refreshSyncAccount(a.id), onSuccess: refresh });
  const undo = useUndo();
  const remove = () => undo.later(`sync:${a.id}`, `„${a.email}“ getrennt`, () => api.deleteSyncAccount(a.id).then(refresh));
  if (undo.hidden(`sync:${a.id}`)) return null;
  const [cls, short] = CLS[a.provider];
  const writable = a.calendars.filter((c) => c.writable);
  const error = a.lastError ? plain(a.lastError, a.lastErrorKind) : reload.error ? errMsg(reload.error) : null;

  return (
    <div className="sync-acc">
      <div className="cal-acc">
        <span className={`prov ${cls}`}>{short}</span>
        <div className="grow">
          <b className="ellipsis">{a.email}</b>
          <span className="hint">
            {PROVIDER_NAME[a.provider]} · lesen & schreiben{a.lastSync && ` · Stand ${fmt(new Date(a.lastSync), 'HH:mm')}`}
          </span>
          {error && (
            <span className="hint err-text">
              <AlertTriangle size={14} className="err-ico" aria-hidden /> {error}
            </span>
          )}
        </div>
        <button
          className="btn ghost icon sm-icon"
          aria-label={`Kalender von ${a.email} auswählen`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>
        <button className="btn ghost icon sm-icon" aria-label={`${a.email} trennen`} onClick={remove}>
          <Trash2 size={16} />
        </button>
      </div>
      {open && (
        <div className="sync-cals">
          {a.calendars.map((c) => (
            <label key={c.id} className="row sp">
              <span className="ellipsis">
                {c.name}
                {!c.writable && <span className="hint"> · nur lesen</span>}
              </span>
              <Switch on={c.enabled} onChange={(v) => upd.mutate({ enabled: { [c.id]: v } })} label={`${c.name} anzeigen`} />
            </label>
          ))}
          {writable.length > 1 && (
            <Field label="Neue Termine speichern in">
              <select
                value={a.defaultCalendarId ?? writable[0]?.id ?? ''}
                onChange={(e) => upd.mutate({ defaultCalendarId: e.target.value })}
              >
                {writable.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="row">
            <button className="btn ghost sm" onClick={() => reload.mutate()}>
              <RefreshCw size={16} className={reload.isPending ? 'spin' : ''} /> Kalender neu laden
            </button>
            {a.provider !== 'caldav' && (
              <a className="btn ghost sm" href={api.connectUrl(a.provider, a.memberId)}>
                <LogIn size={16} /> Neu anmelden
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
