import { describe, expect, it } from 'vitest';
import { hasTemplate, TEMPLATE_GROUPS, templateGroups } from './choreTemplates.ts';
import { choreIcon } from './kidday.ts';

describe('Vorlagen', () => {
  it('jede Vorlage hat ein eigenes Bild (kein Ersatz-Stern)', () => {
    for (const t of TEMPLATE_GROUPS.flatMap((g) => g.items)) expect(choreIcon(t.title).icon, t.title).not.toBe('⭐');
    expect(choreIcon('Wäsche waschen').icon).toBe('🧺');
    expect(choreIcon('Duschen').icon).toBe('🚿');
    expect(choreIcon('Haare kämmen').icon).toBe('🪮');
    expect(choreIcon('Auf Toilette gehen').icon).toBe('🚽');
    expect(choreIcon('Eincremen').icon).toBe('🧴');
  });
  it('Kinder haben Vorlagen für den ganzen Tag, ohne Doppelte (z. B. Duschen)', () => {
    const kids = TEMPLATE_GROUPS.find((g) => g.kids)!.items.map((t) => t.title);
    expect(kids).toEqual(expect.arrayContaining(['Duschen', 'Hände waschen', 'Haare kämmen', 'Schlafanzug anziehen', 'Tisch abräumen']));
    const all = TEMPLATE_GROUPS.flatMap((g) => g.items.map((t) => t.title.toLocaleLowerCase('de')));
    expect(new Set(all).size).toBe(all.length);
  });
  it('Vorlagen geben keine Wiederholung vor – die wählt die Person', () => {
    for (const t of TEMPLATE_GROUPS.flatMap((g) => g.items)) expect(Object.keys(t), t.title).toEqual(['title']);
  });
  it('Kinder sehen ihre Vorlagen zuerst, Eltern den Haushalt', () => {
    expect(templateGroups(true)[0]!.kids).toBe(true);
    expect(templateGroups(false)[0]!.kids).toBe(false);
  });
  it('schon vorhanden: gleiche Person, gleiche Tafel, Groß-/Kleinschreibung egal', () => {
    const todos = [
      { title: 'Bett machen', list: 'chores' as const, memberId: 'k1' },
      { title: 'Lesen', list: 'todo' as const, memberId: 'k1' },
    ];
    expect(hasTemplate(todos, 'k1', 'bett MACHEN')).toBe(true);
    expect(hasTemplate(todos, 'k2', 'Bett machen')).toBe(false);
    expect(hasTemplate(todos, 'k1', 'Lesen')).toBe(false);
  });
  it('in einer Routine: nur Aufgaben dieser Routine zählen', () => {
    const todos = [{ title: 'Zähne putzen', list: 'chores' as const, memberId: 'k1', routine: 'morning' }];
    expect(hasTemplate(todos, 'k1', 'Zähne putzen', 'morning')).toBe(true);
    expect(hasTemplate(todos, 'k1', 'Zähne putzen', 'evening')).toBe(false);
    expect(hasTemplate(todos, 'k1', 'Zähne putzen')).toBe(true);
  });
});
