import { describe, expect, it } from 'vitest';
import {
  choreIcon,
  doneText,
  finishesDay,
  kidLoginWarning,
  freeByEvents,
  inDayOrder,
  readAloud,
  kidDayTodos,
  showsToday,
  slotOf,
  starFor,
  starsFromTomorrow,
  weekRow,
  weekStars,
} from './kidday.ts';

describe('choreIcon', () => {
  it('nimmt ein vorhandenes Emoji, sonst ein passendes Bild', () => {
    expect(choreIcon('🦷 Zähne putzen')).toEqual({ icon: '🦷', text: 'Zähne putzen' });
    expect(choreIcon('Zähne putzen')).toEqual({ icon: '🦷', text: 'Zähne putzen' });
    expect(choreIcon('Schultasche packen').icon).toBe('🎒');
    expect(choreIcon('Bett machen').icon).toBe('🛏️');
    // zwei Aufgaben, zwei Bilder: sonst kann ein Kind, das nicht liest, sie nicht unterscheiden
    expect(choreIcon('Spülmaschine ausräumen').icon).toBe('🧽');
    expect(choreIcon('Tisch decken').icon).toBe('🍽️');
    expect(choreIcon('Etwas Neues')).toEqual({ icon: '⭐', text: 'Etwas Neues' });
    expect(choreIcon('👨‍👩‍👧 Familienrunde').icon).toBe('👨‍👩‍👧');
  });
  it('Musik vor Lernen: „Klavier üben“ ist Musik, „Diktat üben“ Lernen', () => {
    expect(choreIcon('Klavier üben').icon).toBe('🎵');
    expect(choreIcon('Flöte üben').icon).toBe('🎵');
    expect(choreIcon('Geige spielen').icon).toBe('🎵');
    expect(choreIcon('Diktat üben').icon).toBe('✏️');
    expect(choreIcon('Hausaufgaben').icon).toBe('✏️');
  });
});

describe('slotOf', () => {
  it('nach Uhrzeit der Erinnerung', () => {
    expect(slotOf({ remind: { time: '07:00' } })).toBe('Morgens');
    expect(slotOf({ remind: { time: '13:30' } })).toBe('Mittags');
    expect(slotOf({ remind: { time: '19:00' } })).toBe('Abends');
    expect(slotOf({ remind: null })).toBe('Heute');
  });
});

describe('weekStars', () => {
  it('zählt nur diese Woche und dieses Kind', () => {
    const log = [
      { todoId: 'a', memberId: 'm-3', day: '2026-12-07' },
      { todoId: 'b', memberId: 'm-3', day: '2026-12-08' },
      { todoId: 'a', memberId: 'm-3', day: '2026-12-01' },
      { todoId: 'c', memberId: 'm-2', day: '2026-12-08' },
    ];
    expect(weekStars(log, 'm-3', '2026-12-07')).toBe(2);
  });
});

describe('showsToday', () => {
  const base = { done: false, doneAt: null };
  const tue = '2026-12-08'; // Dienstag
  it('nur an ihrem Tag; erledigte von heute bleiben', () => {
    expect(showsToday({ ...base, repeat: 'weekly', remind: { time: '18:00', weekday: 2 } }, tue)).toBe(true);
    expect(showsToday({ ...base, repeat: 'weekly', remind: { time: '18:00', weekday: 2 } }, '2026-12-07')).toBe(false);
    expect(showsToday({ ...base, repeat: 'weekly', remind: null }, '2026-12-07')).toBe(true);
    expect(showsToday({ ...base, repeat: 'monthly', remind: { time: '08:00', monthDay: 8 } }, tue)).toBe(true);
    expect(showsToday({ ...base, repeat: 'monthly', remind: { time: '08:00', monthDay: 9 } }, tue)).toBe(false);
    expect(showsToday({ ...base, repeat: 'none', remind: { time: '08:00', date: '2026-12-10' } }, tue)).toBe(false);
    expect(showsToday({ ...base, repeat: 'none', remind: { time: '08:00', date: '2026-12-01' } }, tue)).toBe(true); // überfällig
    expect(
      showsToday({ repeat: 'weekly', remind: { time: '18:00', weekday: 2 }, done: true, doneAt: 'x' }, '2026-12-09', '2026-12-09'),
    ).toBe(true);
    expect(showsToday({ ...base, repeat: 'daily', remind: null }, tue)).toBe(true);
  });
});

describe('Sterne-Regeln', () => {
  it('am Wand-iPad heute angelegt ⇒ erst ab morgen; Eltern oder gestern ⇒ sofort', () => {
    expect(starsFromTomorrow('2026-12-05', true, '2026-12-05')).toBe(true);
    expect(starsFromTomorrow('2026-12-04', true, '2026-12-05')).toBe(false);
    expect(starsFromTomorrow('2026-12-05', false, '2026-12-05')).toBe(false);
  });
  it('Stern an die Person der Aufgabe, bei „Alle“ an das abhakende Kind', () => {
    expect(starFor({ memberId: 'a' }, 'b')).toBe('a');
    expect(starFor({ memberId: null }, 'b')).toBe('b');
    expect(starFor({ memberId: null }, undefined)).toBeNull();
  });
});

describe('kidDayTodos / weekRow', () => {
  const base = { list: 'chores' as const, repeat: 'daily' as const, remind: null, done: false, doneAt: null };
  const todos = [
    { ...base, id: 'mine', memberId: 'k' },
    { ...base, id: 'sib', memberId: 'x' },
    { ...base, id: 'fam', memberId: null },
    { ...base, id: 'todo', memberId: 'k', list: 'todo' as const },
    { ...base, id: 'sat', memberId: 'k', repeat: 'weekly' as const, remind: { time: '10:00', weekday: 6 } },
    { ...base, id: 'ranzen', memberId: 'k', repeat: 'school' as const },
  ];
  it('eigene + für alle, nur heute Fälliges; „Alle“ aus ⇒ nur eigene', () => {
    const day = (iso: string) => iso.slice(0, 10);
    expect(kidDayTodos(todos, 'k', '2026-12-07', day, true).map((t) => t.id)).toEqual(['mine', 'fam', 'ranzen']); // Montag
    expect(kidDayTodos(todos, 'k', '2026-12-05', day, false, false).map((t) => t.id)).toEqual(['mine', 'sat']); // Samstag
  });
  it('an Schultagen: an schulfreien Tagen nicht; heute schon erledigt bleibt sichtbar', () => {
    const day = (iso: string) => iso.slice(0, 10);
    expect(kidDayTodos(todos, 'k', '2026-12-22', day, false, false).map((t) => t.id)).not.toContain('ranzen'); // Ferien
    const done = [{ ...base, id: 'r', memberId: 'k', repeat: 'school' as const, done: true, doneAt: '2026-12-22T08:00:00Z' }];
    expect(kidDayTodos(done, 'k', '2026-12-22', day, false, false)).toHaveLength(1);
  });
  it('Sterne-Reihe: bis 7 Sterne, Rest als Zahl', () => {
    expect(weekRow(3)).toEqual({ stars: 3, more: 0 });
    expect(weekRow(12)).toEqual({ stars: 7, more: 5 });
    expect(weekRow(-1)).toEqual({ stars: 0, more: 0 });
  });
});

describe('freeByEvents', () => {
  it('Feiertag/Ferien aus dem Kalender (Ende ausschließlich); normale Termine zählen nicht', () => {
    const free = freeByEvents([
      { origin: 'holiday', start: '2026-12-21', end: '2027-01-03', allDay: true, memberIds: [] },
      { origin: 'local', start: '2026-12-07', end: '2026-12-08', allDay: true, memberIds: [] },
    ]);
    expect(free('2026-12-21')).toBe(true);
    expect(free('2027-01-02')).toBe(true);
    expect(free('2027-01-03')).toBe(false);
    expect(free('2026-12-07')).toBe(false);
  });

  it('eigener Termin mit „schulfrei“: nur für seine Personen; ohne Person für alle', () => {
    const sick = {
      origin: 'local' as const,
      start: '2026-12-09',
      end: '2026-12-11',
      allDay: true,
      memberIds: ['k1'],
      local: { schoolFree: true },
    };
    const bridge = {
      origin: 'local' as const,
      start: '2026-12-14',
      end: '2026-12-15',
      allDay: true,
      memberIds: [],
      local: { schoolFree: true },
    };
    expect(freeByEvents([sick, bridge], 'k1')('2026-12-10')).toBe(true);
    expect(freeByEvents([sick, bridge], 'k2')('2026-12-10')).toBe(false);
    expect(freeByEvents([sick, bridge], 'k1')('2026-12-11')).toBe(false); // Ende ausschließlich
    expect(freeByEvents([sick, bridge], 'k2')('2026-12-14')).toBe(true);
    // ohne Schalter zählt derselbe Termin nicht
    expect(freeByEvents([{ ...sick, local: {} }], 'k1')('2026-12-10')).toBe(false);
  });
});

describe('Vorlesen', () => {
  it('offene Aufgaben mit Uhrzeit, ohne Bild-Zeichen; sonst Lob bzw. nichts zu tun', () => {
    const t = (title: string, done = false, time?: string) => ({ title, done, remind: time ? { time } : null });
    expect(readAloud('Nutzer 1', [t('🦷 Zähne putzen', false, '19:30'), t('Bett machen'), t('Lesen', true)])).toBe(
      'Hallo Nutzer 1! Noch 2 Aufgaben: Zähne putzen, um neunzehn Uhr dreißig. Bett machen.',
    );
    expect(readAloud('Nutzer 1', [t('Müll rausbringen', false, '18:00')])).toBe(
      'Hallo Nutzer 1! Noch eine Aufgabe: Müll rausbringen, um achtzehn Uhr.',
    );
    expect(readAloud('Nutzer 1', [t('Lesen', true)])).toBe('Geschafft, Nutzer 1! Du hast heute an alles gedacht.');
    expect(readAloud('Nutzer 1', [])).toBe('Hallo Nutzer 1! Heute hast du nichts zu tun.');
  });

  it('Aufgabe für alle wird als „für alle“ vorgelesen (wie das Schild auf der Karte)', () => {
    expect(
      readAloud('Nutzer 1', [
        { title: 'Tisch decken', done: false, remind: null, memberId: null },
        { title: 'Lesen', done: false, remind: null, memberId: 'k1' },
      ]),
    ).toBe('Hallo Nutzer 1! Noch 2 Aufgaben: Tisch decken, für alle. Lesen.');
  });
});

describe('kidLoginWarning', () => {
  const day = '2026-12-08';
  it('warnt bei Kind mit Eltern-Login', () => expect(kidLoginWarning({ birthday: '2016-05-01' }, 'member', day)).toBe(true));
  it('warnt auch bei Verwalter-Rolle', () => expect(kidLoginWarning({ birthday: '2016-05-01' }, 'admin', day)).toBe(true));
  it('nicht beim Wand-iPad', () => expect(kidLoginWarning({ birthday: '2016-05-01' }, 'display', day)).toBe(false));
  it('nicht ab 18 oder bei Verwandten', () => {
    expect(kidLoginWarning({ birthday: '2000-01-01' }, 'member', day)).toBe(false);
    expect(kidLoginWarning({ relative: true }, 'member', day)).toBe(false);
  });
  it('nicht ohne gewählte Person', () => expect(kidLoginWarning(undefined, 'member', day)).toBe(false));
});

describe('finishesDay', () => {
  const list = [
    { id: 'a', done: true },
    { id: 'b', done: false },
    { id: 'c', done: true },
  ];
  it('feiert, wenn die letzte offene Aufgabe abgehakt wird', () => expect(finishesDay(list, ['b'])).toBe(true));
  it('nicht, wenn noch etwas offen ist oder wieder aufgehakt wird', () => {
    expect(finishesDay([...list, { id: 'd', done: false }], ['b'])).toBe(false);
    expect(finishesDay(list, ['a'])).toBe(false);
    expect(finishesDay(list, ['x'])).toBe(false);
    expect(finishesDay(list, [])).toBe(false);
    expect(finishesDay([...list, { id: 'd', done: false }], ['b', 'd'])).toBe(true); // ganze Routine auf einmal
  });
});

describe('inDayOrder', () => {
  it('Morgens → Abends → ohne Uhrzeit; gleiche Tageszeit behält ihre Reihenfolge, nichts geht verloren', () => {
    const at = (id: string, time?: string) => ({ id, remind: time ? { time } : null });
    const list = [at('frei'), at('abend', '19:00'), at('b', '08:00'), at('a', '07:00'), at('mittag', '12:00')];
    expect(inDayOrder(list).map((t) => t.id)).toEqual(['b', 'a', 'mittag', 'abend', 'frei']);
  });
});

describe('doneText', () => {
  it('Kind mit offenen Aufgaben „für alle“: noch nicht „Alles erledigt“ (wie Mein Tag)', () => {
    expect(doneText(true, 2)).toBe('Deine erledigt – noch 2 für alle');
  });
  it('sonst: Lob, Kind mit Stern', () => {
    expect(doneText(true, 0)).toBe('Alles erledigt – super! ⭐');
    expect(doneText(false, 3)).toBe('Alles erledigt – super!');
  });
});
