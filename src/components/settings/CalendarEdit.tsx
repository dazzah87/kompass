import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { feedUrlProblem } from '../../../shared/providers';
import type { CalendarSource } from '../../../shared/types';
import { api } from '../../api';
import { Field } from '../ui';
import { errMsg } from '../../lib/mutationErrors';

/** Verbundenen Kalender-Link ändern: Name und – falls der Anbieter einen neuen ausgibt – der Link; hier auch entfernen (mit Rückgängig).
 *  Der alte Link wird nie angezeigt (geheim, bleibt auf dem Server); leer lassen = er bleibt. */
export function CalendarEdit({ c, onDone, onRemove }: { c: CalendarSource; onDone: () => void; onRemove: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(c.account || c.name);
  const [url, setUrl] = useState('');
  const problem = feedUrlProblem(url);
  const save = useMutation({
    meta: { errorShown: true },
    mutationFn: () => api.updateCalendar(c.id, { account: name.trim(), name: name.trim(), ...(url.trim() ? { url: url.trim() } : {}) }),
    onSuccess: () => {
      onDone();
      void qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] }));
    },
  });
  return (
    <form
      className="note form-box set-form cal-edit"
      aria-label={`${c.account || c.name} bearbeiten`}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Field label="Name">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="z. B. Schule oder nutzer1@gmail.com"
          maxLength={80}
          autoCapitalize="sentences"
        />
      </Field>
      <Field label="Neuer Kalender-Link (leer lassen, wenn er bleibt)">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://… oder webcal://…"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </Field>
      {problem && (
        <div className="note err" role="alert">
          {problem}
        </div>
      )}
      {save.error && (
        <div className="note err" role="alert">
          {errMsg(save.error)}
        </div>
      )}
      <div className="row">
        <button className="btn sm" type="submit" disabled={!name.trim() || !!problem || save.isPending}>
          Speichern
        </button>
        <button className="btn ghost sm" type="button" onClick={onDone}>
          Abbrechen
        </button>
        <button className="btn ghost sm danger cal-edit-del" type="button" onClick={onRemove}>
          <Trash2 size={16} /> Entfernen
        </button>
      </div>
    </form>
  );
}
