// Ansicht von „Mein Tag“ je Kind (Eltern): Bilder mit Sternen oder Liste mit Wochenziel, optional mit Taschengeld.
// Bewusst kein Vergleich zwischen Geschwistern – jedes Kind sieht nur sein eigenes Ziel.
import { KID_VIEWS, kidDayRules, suggestList, type KidViewChoice } from '../../../shared/kidView';
import { isKidAmong } from '../../../shared/timetable';
import { DEFAULT_GOAL, euro, goalHint, MAX_GOAL, parseAllowance, type WeekGoal } from '../../../shared/weekGoal';
import { useApp } from '../../ctx';
import { dayKey } from '../../lib/date';
import { useSaveSettings, useStars } from '../../hooks';
import { Card, NumberInput, Seg, SetRow } from './common';

export function KidViewSettings() {
  const { members, settings } = useApp();
  const stars = useStars().data;
  const save = useSaveSettings();
  const today = dayKey(new Date());
  const kids = members.filter((m) => isKidAmong(m, members, today));
  if (!kids.length) return null;
  // Vom zuletzt gespeicherten Stand aus: Ziele zweier Kinder schnell nacheinander ändern darf keins verlieren
  const setGoal = (id: string, change: Partial<WeekGoal>) =>
    save.mutate((now) => ({
      todos: { weekGoals: { ...now.todos.weekGoals, [id]: { goal: suggest(id), allowance: null, ...now.todos.weekGoals[id], ...change } } },
    }));
  // Zur Liste gehört ein Ziel: beim ersten Mal vorgeschlagen, ein früheres gilt weiter (auch nach einem Abstecher zu Bildern)
  const setView = (id: string, choice: KidViewChoice) =>
    save.mutate((now) => ({
      todos: {
        kidViews: { ...now.todos.kidViews, [id]: { ...now.todos.kidViews[id], ...choice } },
        ...(choice.view === 'list' ? { weekGoals: { [id]: { goal: suggest(id), allowance: null }, ...now.todos.weekGoals } } : {}),
      },
    }));
  // Vorschlag fürs Ziel: so viel wie letzte Woche geschafft (wenn es mehr als eine Handvoll war)
  const suggest = (id: string) => {
    const last = stars?.[id]?.lastWeek ?? 0;
    return last >= 5 ? Math.min(MAX_GOAL, last) : DEFAULT_GOAL;
  };
  return (
    <Card
      title="Ansicht je Kind"
      hint="Bilder für die Kleinen, eine Liste mit Wochenziel für die Großen."
      info="Bilder: große Karten und Sterne, geht ohne Lesen. Liste: Zeilen und ein Ziel von Montag bis Sonntag. Gesammelte Sterne bleiben beim Wechsel erhalten."
    >
      {kids.map((m) => {
        const { view, goal: g } = kidDayRules(settings.todos, m.id);
        const age = suggestList(settings.todos, m, today);
        const c = stars?.[m.id];
        return (
          <div key={m.id}>
            <SetRow title={m.name} hint={g ? goalHint(c?.week ?? 0, c?.lastWeek ?? 0, g) : 'Sammelt einzelne Sterne'}>
              <div role="group" aria-label={`Ansicht für ${m.name}`}>
                <Seg
                  label={`Ansicht für ${m.name}`}
                  value={view}
                  options={KID_VIEWS.map((v) => [v.id, v.label])}
                  onChange={(v) => setView(m.id, { view: v, asked: true })}
                />
              </div>
            </SetRow>
            {age !== null && (
              <SetRow title={`${m.name} ist schon ${age}`} hint="Liest dein Kind sicher? Dann passt vielleicht die Liste.">
                <button type="button" className="btn ghost sm" onClick={() => setView(m.id, { view: 'pictures', asked: true })}>
                  Nicht jetzt
                </button>
              </SetRow>
            )}
            {g && (
              <>
                <SetRow title="Aufgaben je Woche" hint="Erledigte Aufgaben von Montag bis Sonntag">
                  <NumberInput
                    value={g.goal}
                    min={1}
                    max={MAX_GOAL}
                    label={`Aufgaben je Woche für ${m.name}`}
                    onChange={(v) => setGoal(m.id, { goal: v })}
                  />
                </SetRow>
                <SetRow
                  title="Taschengeld"
                  hint={
                    g.allowance
                      ? `${euro(g.allowance)}, wenn das Ziel erreicht ist. Auszahlen macht ihr selbst`
                      : 'Leer lassen, wenn es keins gibt'
                  }
                >
                  <AllowanceInput
                    value={g.allowance}
                    label={`Taschengeld für ${m.name}`}
                    onChange={(v) => setGoal(m.id, { allowance: v })}
                  />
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
