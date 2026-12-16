// Vorlagen für Aufgaben (rein): schnell Übliches hinzufügen. Titel passen zu den Bildern bei „Mein Tag“ (shared/kidday.ts).
import type { Todo } from './types.ts';

/** Ohne feste Wiederholung – die wählt die Person im Vorlagen-Fenster selbst */
export interface ChoreTemplate {
  title: string;
}
export interface TemplateGroup {
  title: string;
  kids: boolean;
  items: ChoreTemplate[];
}

export const TEMPLATE_GROUPS: TemplateGroup[] = [
  {
    title: 'Für Kinder',
    kids: true,
    items: [
      { title: 'Zähne putzen morgens' },
      { title: 'Zähne putzen abends' },
      { title: 'Duschen' },
      { title: 'Hände waschen' },
      { title: 'Auf Toilette gehen' },
      { title: 'Eincremen' },
      { title: 'Haare kämmen' },
      { title: 'Anziehen' },
      { title: 'Bett machen' },
      { title: 'Schlafanzug anziehen' },
      { title: 'Schulranzen packen' },
      { title: 'Hausaufgaben' },
      { title: 'Lesen' },
      { title: 'Instrument üben' },
      { title: 'Zimmer aufräumen' },
      { title: 'Spielzeug aufräumen' },
      { title: 'Schuhe wegräumen' },
      { title: 'Wäsche in den Korb' },
      { title: 'Tisch decken' },
      { title: 'Tisch abräumen' },
      { title: 'Haustier füttern' },
      { title: 'Pflanzen gießen' },
    ],
  },
  {
    title: 'Haushalt',
    kids: false,
    items: [
      { title: 'Müll rausbringen' },
      { title: 'Spülmaschine ausräumen' },
      { title: 'Wäsche waschen' },
      { title: 'Staubsaugen' },
      { title: 'Bad putzen' },
      { title: 'Bettwäsche wechseln' },
      { title: 'Einkaufen' },
    ],
  },
];

/** Kinder sehen ihre Vorlagen zuerst */
export const templateGroups = (kid: boolean) => (kid ? TEMPLATE_GROUPS : [...TEMPLATE_GROUPS].reverse());

/** Steht diese Vorlage bei der Person schon (offen oder erledigt) auf der Tafel? Mit `routine` nur in dieser Routine. */
export const hasTemplate = (
  todos: Pick<Todo, 'title' | 'list' | 'memberId' | 'routine'>[],
  memberId: string | null,
  title: string,
  routine?: string,
) =>
  todos.some(
    (t) =>
      t.list === 'chores' &&
      t.memberId === memberId &&
      (!routine || t.routine === routine) &&
      t.title.toLocaleLowerCase('de') === title.toLocaleLowerCase('de'),
  );
