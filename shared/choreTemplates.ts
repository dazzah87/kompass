// Vorlagen für Aufgaben (rein): schnell Übliches hinzufügen. Titel passen zu den Bildern bei „Mein Tag“ (shared/kidday.ts).
import type { Repeat, Todo } from './types.ts';

export interface ChoreTemplate { title: string; repeat: Repeat }
export interface TemplateGroup { title: string; kids: boolean; items: ChoreTemplate[] }

export const TEMPLATE_GROUPS: TemplateGroup[] = [
  {
    title: 'Für Kinder', kids: true,
    items: [
      { title: 'Zähne putzen morgens', repeat: 'daily' },
      { title: 'Zähne putzen abends', repeat: 'daily' },
      { title: 'Duschen', repeat: 'daily' },
      { title: 'Hände waschen', repeat: 'daily' },
      { title: 'Haare kämmen', repeat: 'daily' },
      { title: 'Anziehen', repeat: 'daily' },
      { title: 'Bett machen', repeat: 'daily' },
      { title: 'Schlafanzug anziehen', repeat: 'daily' },
      { title: 'Schulranzen packen', repeat: 'school' },
      { title: 'Hausaufgaben', repeat: 'school' },
      { title: 'Lesen', repeat: 'daily' },
      { title: 'Instrument üben', repeat: 'daily' },
      { title: 'Zimmer aufräumen', repeat: 'weekly' },
      { title: 'Spielzeug aufräumen', repeat: 'daily' },
      { title: 'Schuhe wegräumen', repeat: 'daily' },
      { title: 'Wäsche in den Korb', repeat: 'daily' },
      { title: 'Tisch decken', repeat: 'daily' },
      { title: 'Tisch abräumen', repeat: 'daily' },
      { title: 'Haustier füttern', repeat: 'daily' },
      { title: 'Pflanzen gießen', repeat: 'weekly' },
    ],
  },
  {
    title: 'Haushalt', kids: false,
    items: [
      { title: 'Müll rausbringen', repeat: 'weekly' },
      { title: 'Spülmaschine ausräumen', repeat: 'daily' },
      { title: 'Wäsche waschen', repeat: 'weekly' },
      { title: 'Staubsaugen', repeat: 'weekly' },
      { title: 'Bad putzen', repeat: 'weekly' },
      { title: 'Bettwäsche wechseln', repeat: 'monthly' },
      { title: 'Einkaufen', repeat: 'weekly' },
    ],
  },
];

/** Kinder sehen ihre Vorlagen zuerst */
export const templateGroups = (kid: boolean) => (kid ? TEMPLATE_GROUPS : [...TEMPLATE_GROUPS].reverse());

/** Steht diese Vorlage bei der Person schon (offen oder erledigt) auf der Tafel? */
export const hasTemplate = (todos: Pick<Todo, 'title' | 'list' | 'memberId'>[], memberId: string | null, title: string) =>
  todos.some((t) => t.list === 'chores' && t.memberId === memberId && t.title.toLocaleLowerCase('de') === title.toLocaleLowerCase('de'));
