// Reiter „Aufgaben“: Spalte „Alle“, „Mein Tag“ fuer Kinder, Vorlagen, Stufen, Belohnungen, Aufraeumen erledigter Aufgaben.
import { useApp } from '../../ctx';
import { useSaveSettings, useTodos } from '../../hooks';
import { Switch } from '../ui';
import { Card, NumberInput, SetRow } from './common';
import { RewardsSettings } from './RewardsSettings';

export function ChoresSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  // Was verschwindet, wenn „Alle“ aus ist? (bleibt gespeichert und kommt beim Einschalten zurueck)
  const familyOpen = (useTodos().data ?? []).filter((t) => t.list === 'chores' && t.memberId === null && !t.done).length;
  return (
    <>
    <Card title="Aufgaben" hint="Die Tafel mit einer Spalte je Person.">
      <SetRow title="Spalte „Alle“" hint={s.todos.familyColumn ? 'Aufgaben ohne bestimmte Person' : familyOpen ? `aus – ${familyOpen} offene Aufgabe${familyOpen === 1 ? '' : 'n'} ohne Person ausgeblendet (bleiben gespeichert)` : 'aus'}>
        <Switch on={s.todos.familyColumn} onChange={(v) => save.mutate({ todos: { familyColumn: v } })} label="Spalte Alle" />
      </SetRow>
      <SetRow title="„Mein Tag“ für Kinder" hint="große Bildkarten zum Abhaken, Sterne der Woche">
        <Switch on={s.todos.kidDay} onChange={(v) => save.mutate({ todos: { kidDay: v } })} label="Mein Tag" />
      </SetRow>
      <SetRow title="Vorlagen" hint="übliche Aufgaben mit einem Tipp hinzufügen (Knopf neben dem Eingabefeld und bei „Mein Tag“)">
        <Switch on={s.todos.templates} onChange={(v) => save.mutate({ todos: { templates: v } })} label="Vorlagen" />
      </SetRow>
      <SetRow title="Stufen für Kinder" hint="mit gesammelten Sternen befördert werden – vom Entdecker 🧭 bis zum Weltentdecker 🌍 (bei „Mein Tag“)">
        <Switch on={s.todos.ranks} onChange={(v) => save.mutate({ todos: { ranks: v } })} label="Stufen" />
      </SetRow>
      <SetRow title="Countdown für Vorfreude" hint="„noch 5-mal schlafen“ bis Urlaub, Geburtstag oder Ferien (bei „Mein Tag“, wird mit vorgelesen)">
        <Switch on={s.todos.countdown} onChange={(v) => save.mutate({ todos: { countdown: v } })} label="Countdown" />
      </SetRow>
      <SetRow title="Belohnungen" hint="Sterne gegen Belohnungen eintauschen, die ihr festlegt (bei „Mein Tag“)">
        <Switch on={s.todos.rewards} onChange={(v) => save.mutate({ todos: { rewards: v } })} label="Belohnungen" />
      </SetRow>
      <SetRow title="Erledigtes aufräumen" hint="einmalige Aufgaben; wiederkehrende setzen sich selbst zurück">
        <span className="hour-range">nach <NumberInput value={s.todos.keepDoneDays} min={0} max={60} label="Tage" onChange={(v) => save.mutate({ todos: { keepDoneDays: v } })} /> Tagen</span>
      </SetRow>
    </Card>
    {s.todos.rewards && <RewardsSettings />}
    </>
  );
}
