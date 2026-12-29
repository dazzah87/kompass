// Wochenziel (Eltern): je Kind statt einzelner Sterne ein Ziel für die Woche, optional mit Taschengeld.
// Bewusst kein Vergleich zwischen Geschwistern – jedes Kind sieht nur sein eigenes Ziel.
import { isKidAmong } from '../../../shared/timetable';
import { DEFAULT_GOAL, euro, goalHint, MAX_GOAL, parseAllowance, type WeekGoal } from '../../../shared/weekGoal';
import { useApp } from '../../ctx';
import { dayKey } from '../../lib/date';
import { useSaveSettings, useStars } from '../../hooks';
import { Switch } from '../ui';
import { Card, NumberInput, SetRow } from './common';

export function WeekGoalSettings() {
  const { members, settings } = useApp();
  const stars = useStars().data;
  const save = useSaveSettings();
  const goals = settings.todos.weekGoals;
  const today = dayKey(new Date());
  const kids = members.filter((m) => isKidAmong(m, members, today));
  if (!kids.length) return null;
  // Vom zuletzt gespeicherten Stand aus: Ziele zweier Kinder schnell nacheinander ändern darf keins verlieren
  const set = (id: string, change: Partial<WeekGoal> | null) =>
    save.mutate((now) => {
      const { [id]: old, ...others } = now.todos.weekGoals;
      return { todos: { weekGoals: change ? { ...others, [id]: { goal: DEFAULT_GOAL, allowance: null, ...old, ...change } } : others } };
    });
  // Vorschlag beim Einschalten: so viel wie letzte Woche geschafft (wenn es mehr als eine Handvoll war)
  const suggest = (id: string) => {
    const last = stars?.[id]?.lastWeek ?? 0;
    return last >= 5 ? Math.min(MAX_GOAL, last) : DEFAULT_GOAL;
  };
  return (
    <Card
      title="Wochenziel"
      hint="Für ältere Kinder: statt einzelner Sterne ein Ziel für die ganze Woche (Mo–So). Jedes Kind sieht nur sein eigenes Ziel."
    >
      {kids.map((m) => {
        const g = goals[m.id];
        const c = stars?.[m.id];
        return (
          <div key={m.id}>
            <SetRow title={m.name} hint={g ? goalHint(c?.week ?? 0, c?.lastWeek ?? 0, g) : 'Sammelt einzelne Sterne'}>
              <Switch
                on={!!g}
                onChange={(v) => set(m.id, v ? { goal: suggest(m.id), allowance: null } : null)}
                label={`Wochenziel für ${m.name}`}
              />
            </SetRow>
            {g && (
              <>
                <SetRow title="Aufgaben je Woche" hint="Erledigte Aufgaben von Montag bis Sonntag">
                  <NumberInput
                    value={g.goal}
                    min={1}
                    max={MAX_GOAL}
                    label={`Aufgaben je Woche für ${m.name}`}
                    onChange={(v) => set(m.id, { goal: v })}
                  />
                </SetRow>
                <SetRow
                  title="Taschengeld"
                  hint={
                    g.allowance
                      ? `${euro(g.allowance)}, wenn das Ziel erreicht ist – auszahlen macht ihr selbst`
                      : 'Freiwillig – leer lassen für ohne'
                  }
                >
                  <AllowanceInput value={g.allowance} label={`Taschengeld für ${m.name}`} onChange={(v) => set(m.id, { allowance: v })} />
                </SetRow>
              </>
            )}
          </div>
        );
      })}
    </Card>
  );
}

/** Betrag in Euro („2,50“); leer = ohne Taschengeld */
function AllowanceInput({ value, label, onChange }: { value: number | null; label: string; onChange: (v: number | null) => void }) {
  const shown = value ? euro(value).replace(' €', '') : '';
  return (
    <input
      key={shown}
      className="num-input"
      type="text"
      inputMode="decimal"
      placeholder="€"
      defaultValue={shown}
      aria-label={label}
      onBlur={(e) => {
        const raw = e.target.value.trim().replace('€', '').replace(',', '.').trim();
        const v = raw === '' ? null : parseAllowance(Number(raw));
        if (v === undefined || Number.isNaN(Number(raw))) e.target.value = shown;
        else if (v !== value) onChange(v);
      }}
    />
  );
}
