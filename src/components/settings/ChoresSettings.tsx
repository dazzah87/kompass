// Reiter „Aufgaben“: die Tafel – Spalte „Alle“, Vorlagen, Aufraeumen erledigter Aufgaben. („Mein Tag“, Stufen, Belohnungen: Reiter „Kinder“)
import { useApp } from '../../ctx';
import { useSaveSettings, useTodos } from '../../hooks';
import { Switch } from '../ui';
import { Card, NumberInput, SetRow } from './common';

export function ChoresSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  // Was verschwindet, wenn „Alle“ aus ist? (bleibt gespeichert und kommt beim Einschalten zurueck)
  const familyOpen = (useTodos().data ?? []).filter((t) => t.list === 'chores' && t.memberId === null && !t.done).length;
  return (
    <Card title="Aufgaben" hint="Die Tafel mit einer Spalte je Person.">
      <SetRow
        title="Spalte „Alle“"
        hint={
          s.todos.familyColumn
            ? 'Aufgaben ohne bestimmte Person'
            : familyOpen
              ? `Aus – ${familyOpen} offene Aufgabe${familyOpen === 1 ? '' : 'n'} ohne Person ausgeblendet (bleiben gespeichert)`
              : 'Aus'
        }
      >
        <Switch on={s.todos.familyColumn} onChange={(v) => save.mutate({ todos: { familyColumn: v } })} label="Spalte Alle" />
      </SetRow>
      <SetRow title="Vorlagen" hint="Übliche Aufgaben mit einem Tipp hinzufügen (neben dem Eingabefeld und bei „Mein Tag“)">
        <Switch on={s.todos.templates} onChange={(v) => save.mutate({ todos: { templates: v } })} label="Vorlagen" />
      </SetRow>
      <SetRow title="Erledigtes aufräumen" hint="Einmalige Aufgaben; wiederkehrende setzen sich selbst zurück">
        <span className="hour-range">
          nach{' '}
          <NumberInput
            value={s.todos.keepDoneDays}
            min={0}
            max={60}
            label="Tage"
            onChange={(v) => save.mutate({ todos: { keepDoneDays: v } })}
          />{' '}
          Tagen
        </span>
      </SetRow>
    </Card>
  );
}
