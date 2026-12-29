// Urlaubstage einer Person (nur Verwalter, nur mit „Vorfreude“): Anspruch je Jahr und Resturlaub fürs laufende und nächste Jahr.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { fmtDays, parseDays } from '../../../shared/leave';
import type { Member } from '../../../shared/types';
import { careGivers } from '../../../shared/vacationCare';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { dayKey } from '../../lib/date';
import { SetRow } from './common';

export function LeaveFields({ m }: { m: Member }) {
  const { members, isAdmin, settings } = useApp();
  const qc = useQueryClient();
  const upd = useMutation({
    mutationFn: (p: Parameters<typeof api.setLeave>[1]) => api.setLeave(m.id, p),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] }),
  });
  const today = dayKey(new Date());
  if (!isAdmin || !settings.features.vacation || !careGivers(members, today).some((p) => p.id === m.id)) return null;
  const year = Number(today.slice(0, 4));
  return (
    <>
      <SetRow
        title="Urlaubstage im Jahr"
        hint="Leer lassen, wenn Kompass nicht mitzählen soll"
        info="Gilt jedes Jahr neu. Wie viele Tage noch frei sind, steht in „Vorfreude“ unter „Planen“."
      >
        <DaysInput value={m.leave?.days ?? 0} label={`Urlaubstage im Jahr für ${m.name}`} onChange={(days) => upd.mutate({ days })} />
      </SetRow>
      {!!m.leave?.days &&
        [year, year + 1].map((y) => (
          <SetRow key={y} title={`Resturlaub aus ${y - 1}`} hint={`Kommt ${y} dazu`}>
            <DaysInput
              value={m.leave?.carry[y] ?? 0}
              label={`Resturlaub aus ${y - 1} für ${m.name}`}
              onChange={(carry) => upd.mutate({ year: y, carry })}
            />
          </SetRow>
        ))}
    </>
  );
}

/** Tage („2,5“); leer = 0 */
function DaysInput({ value, label, onChange }: { value: number; label: string; onChange: (v: number) => void }) {
  const shown = value ? fmtDays(value) : '';
  return (
    <input
      key={shown}
      className="num-input"
      type="text"
      inputMode="decimal"
      placeholder="–"
      defaultValue={shown}
      aria-label={label}
      onBlur={(e) => {
        const v = parseDays(Number(e.target.value.trim().replace(',', '.')));
        if (v === undefined) e.target.value = shown;
        else if (v !== value) onChange(v);
      }}
    />
  );
}
