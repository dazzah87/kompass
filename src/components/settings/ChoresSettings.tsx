// Reiter „Aufgaben“: die Tafel – Spalte „Alle“, Vorlagen, Aufraeumen erledigter Aufgaben. („Mein Tag“, Stufen, Belohnungen: Reiter „Kinder“)
import { useApp } from '../../ctx';
import { useSaveSettings, useTodos } from '../../hooks';
import { Switch } from '../ui';
import { keepChoices } from '../../lib/choices';
import { Card, ChoiceSelect, SetRow } from './common';

export function ChoresSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  // Was verschwindet, wenn „Alle“ aus ist? (bleibt gespeichert und kommt beim Einschalten zurueck)
  const familyOpen = (useTodos().data ?? []).filter((t) => t.list === 'chores' && t.memberId === null && !t.done).length;
  return (
    <Card title="Aufgaben" hint="Die Tafel hat eine Spalte je Person.">
      <SetRow
        title="Spalte „Alle“"
        hint={
          s.todos.familyColumn
            ? 'Für Aufgaben ohne bestimmte Person'
            : familyOpen
              ? `Aus – ${familyOpen} offene Aufgabe${familyOpen === 1 ? '' : 'n'} ohne Person ausgeblendet (bleiben gespeichert)`
              : 'Aus'
        }
      >
        <Switch on={s.todos.familyColumn} onChange={(v) => save.mutate({ todos: { familyColumn: v } })} label="Spalte Alle" />
      </SetRow>
      <SetRow title="Vorlagen" hint="Übliche Aufgaben mit einem Tipp hinzufügen">
        <Switch on={s.todos.templates} onChange={(v) => save.mutate({ todos: { templates: v } })} label="Vorlagen" />
      </SetRow>
      <SetRow title="Erledigtes aufräumen" hint="Einmalige Aufgaben. Wiederkehrende öffnen sich von selbst neu">
        <ChoiceSelect
          value={s.todos.keepDoneDays}
          choices={keepChoices(s.todos.keepDoneDays)}
          label="Erledigtes aufräumen"
          onChange={(v) => save.mutate({ todos: { keepDoneDays: v } })}
        />
      </SetRow>
    </Card>
  );
}
