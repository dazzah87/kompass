import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CalendarSource } from '../../../shared/types';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { MultiMemberPicker } from '../ui';
import { errMsg } from './common';

/** „Für wen?“ eines Kalender-Links: mehrere Personen möglich, keine = ganze Familie.
 *  Ändert nur die Zuordnung der Termine – der Kalender bleibt in der Liste, in der er verbunden wurde. */
export function CalendarWho({ c }: { c: CalendarSource }) {
  const { members, toast } = useApp();
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (memberIds: string[]) => api.updateCalendar(c.id, { memberIds }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['calendars'] }).then(() => qc.invalidateQueries({ queryKey: ['events'] })),
    onError: (e) => toast({ text: errMsg(e) }),
  });
  const value = save.isPending && save.variables ? save.variables : c.memberIds;
  return (
    <div className="cal-who" role="group" aria-label={`Für wen: ${c.account || c.name}`}>
      <span className="hint">Für wen?</span>
      <MultiMemberPicker members={members} value={value} onChange={(v) => save.mutate(v)} />
    </div>
  );
}
