import { describe, expect, it } from 'vitest';
import type { CalendarEvent, Timetable, Todo } from '../../shared/types';
import {
  awayOnly,
  rowSpan,
  openByPerson,
  openToday,
  openOf,
  schoolDay,
  schoolRow,
  schoolRows,
  schoolGroups,
  schoolShort,
  staleText,
  startsIn,
  moreText,
  timeGroups,
  dayRows,
  firstTomorrow,
  isSoon,
  nextBusyDay,
} from './start';

const at = (h: number, m = 0) => new Date(2026, 11, 17, h, m).toISOString();
const ev = (id: string, s: string, e: string) => ({ id, start: s, end: e, allDay: false });
const now = new Date(2026, 11, 17, 12, 0);

describe('Startseite: Termine nach Uhrzeit', () => {
  const list = [
    ev('büro', at(9), at(16, 30)),
    ev('turnen', at(11, 30), at(12, 30)),
    ev('a', at(17, 30), at(19)),
    ev('b', at(17, 30), at(18)),
    ev('c', at(19), at(20)),
    ev('vorbei', at(8), at(9)),
  ];
  it('Laufendes unter „Jetzt“, Gleichzeitiges unter einer Uhrzeit', () => {
    const { groups, more } = timeGroups(list, now);
    expect(groups.map((g) => [g.label, g.events.map((e) => e.id)])).toEqual([
      ['Jetzt', ['büro', 'turnen']],
      ['17:30', ['a', 'b']],
      ['19:00', ['c']],
    ]);
    expect(groups[0]!.now).toBe(true);
    expect(more).toBe(0);
  });
  it('höchstens max Termine, der Rest zählt als „weitere“', () => {
    const { groups, more } = timeGroups(list, now, 4);
    expect(groups.map((g) => g.label)).toEqual(['Jetzt', '17:30']);
    expect(more).toBe(1);
  });
  it('gleichzeitige Termine werden nie getrennt', () => {
    const { groups, more } = timeGroups(list, now, 3);
    expect(groups.map((g) => g.events.length)).toEqual([2]);
    expect(more).toBe(3);
  });
});

const todo = (p: Partial<Todo>): Todo => ({
  id: 'x',
  title: 't',
  list: 'chores',
  memberId: null,
  done: false,
  doneAt: null,
  repeat: 'none',
  remind: null,
  createdAt: '',
  createdBy: null,
  ...p,
});

describe('Startseite: Listen und Aufgaben', () => {
  const todos = [
    todo({ title: 'Milch', list: 'shopping' }),
    todo({ title: 'Brot', list: 'shopping', done: true }),
    todo({ memberId: 'm-1' }),
    todo({ memberId: 'm-1', done: true }),
    todo({ memberId: 'm-2', alsoIds: ['m-1'] }),
    todo({}),
  ];
  it('nur Offenes zählt', () => expect(openOf(todos, 'shopping')).toEqual({ count: 1, titles: ['Milch'] }));
  it('je Person, Familienaufgaben zuletzt, Personen ohne Offenes fehlen', () =>
    expect(openByPerson(todos, ['m-1', 'm-2', 'm-3'])).toEqual([
      { id: 'm-1', open: 2 },
      { id: 'm-2', open: 1 },
      { id: '', open: 1 },
    ]));
});

describe('Startseite: heute offene Aufgaben', () => {
  const every = { schoolDay: () => true, due: () => true, family: true };
  const titles = (list: Todo[], o: Partial<Parameters<typeof openToday<Todo>>[2]> = {}) =>
    openToday(list, '2026-12-16', { ...every, ...o }).map((t) => t.title);
  it('Erledigtes und andere Listen nicht', () =>
    expect(titles([todo({ title: 'a' }), todo({ title: 'b', done: true }), todo({ title: 'c', list: 'todo' })])).toEqual(['a']));
  it('Routine außerhalb ihres Zeitfensters nicht (sonst zählte morgens die Abendroutine)', () =>
    expect(titles([todo({ title: 'a', routine: 'abend' }), todo({ title: 'b' })], { due: (t) => t.routine !== 'abend' })).toEqual(['b']));
  it('wöchentlich nur am eigenen Tag, „an Schultagen“ nur, wenn die Person Schule hat', () => {
    const weekly = (title: string, weekday: number) =>
      todo({ title, repeat: 'weekly', remind: { weekday, time: '08:00' } as Todo['remind'] });
    expect(titles([weekly('Mi', 3), weekly('Fr', 5)])).toEqual(['Mi']);
    const school = [todo({ title: 'a', repeat: 'school', memberId: 'm-1' }), todo({ title: 'b', repeat: 'school', memberId: 'm-2' })];
    expect(titles(school, { schoolDay: (id) => id === 'm-2' })).toEqual(['b']);
  });
  it('Aufgaben für alle nur, wenn die Spalte „Alle“ an ist', () => {
    const list = [todo({ title: 'a', memberId: null }), todo({ title: 'b', memberId: 'm-1' })];
    expect(titles(list)).toEqual(['a', 'b']);
    expect(titles(list, { family: false })).toEqual(['b']);
  });
});

describe('Startseite: Schultag', () => {
  const plan = {
    periods: [
      { start: '08:00', end: '08:45' },
      { start: '08:50', end: '09:35' },
      { start: '09:55', end: '10:40' },
    ],
    cells: { '4-0': { subject: 'Mathe' }, '4-2': { subject: 'Sport' } },
  };
  it('erstes Fach und Schulschluss', () =>
    expect(schoolDay(plan, '2026-12-17', 4)).toEqual({ count: 2, first: 'Mathe', from: '08:00', until: '10:40' }));
  it('Wochenende und Tage ohne Unterricht: nichts', () => {
    expect(schoolDay(plan, '2026-12-19', 6)).toBeNull();
    expect(schoolDay(plan, '2026-12-14', 1)).toBeNull();
  });
});

describe('Startseite: Urlaub', () => {
  it('nur Urlaub und Ferien, keine Geburtstage oder Feste', () =>
    expect(awayOnly([{ icon: '🎂' }, { icon: '🧳' }, { icon: '🎉' }, { icon: '❄️' }]).map((c) => c.icon)).toEqual(['🧳', '❄️']));
});

describe('Startseite: „und … weitere“', () => {
  it('Einzahl und Mehrzahl', () => expect([1, 2].map(moreText)).toEqual(['und 1 weiterer', 'und 2 weitere']));
});

describe('Startseite: Raster', () => {
  it('Zeilen nach Höhe samt Abstand, aufgerundet, mindestens eine', () => {
    expect(rowSpan(100, 16, 4)).toBe(29);
    expect(rowSpan(101, 16, 4)).toBe(30);
    expect(rowSpan(0, 0, 4)).toBe(1);
  });
});

describe('Startseite: Schule in „Heute“', () => {
  const row = schoolRow({ count: 5, from: '08:00', until: '12:35' }, now, 'kind');
  it('läuft von der ersten bis zur letzten Stunde am selben Tag', () =>
    expect([row.start, row.end, row.memberIds]).toEqual([at(8), at(12, 35), ['kind']]));
  it('steht bis Schulschluss unter „Jetzt“, danach nicht mehr', () => {
    expect(timeGroups([row], now).groups[0]?.label).toBe('Jetzt');
    expect(timeGroups([row], new Date(2026, 11, 17, 13)).groups).toEqual([]);
  });
});

describe('Startseite: Schultage in „Heute“', () => {
  const plan = {
    id: 't',
    memberId: 'kind',
    periods: [{ start: '08:00', end: '08:45' }],
    cells: { '4-0': { subject: 'Mathe' } },
  } as unknown as Timetable;
  const day = '2026-12-17';
  const allDay = (extra: object) =>
    ({ id: 'x', title: 'Frei', start: day, end: '2026-12-18', allDay: true, memberIds: [], ...extra }) as unknown as CalendarEvent;
  it('normaler Schultag: eine Zeile je Kind', () => expect(schoolRows([plan], [], now, day).map((r) => r.memberIds)).toEqual([['kind']]));
  it('Feiertag oder Ferien: keine Schule', () => expect(schoolRows([plan], [allDay({ origin: 'holiday' })], now, day)).toEqual([]));
  it('Kurzfassung: bis Schulschluss die Uhrzeit, danach der nächste Tag, ohne Schule „frei“', () => {
    const row = schoolRows([plan], [], now, day)[0]!;
    const next = { ...row, start: new Date(2026, 11, 18, 8, 0).toISOString(), end: new Date(2026, 11, 18, 12, 0).toISOString() };
    expect(schoolShort(row, next, new Date(2026, 11, 17, 8, 44))).toBe('bis 08:45');
    expect(schoolShort(row, next, new Date(2026, 11, 17, 8, 45))).toBe('morgen ab 08:00');
    expect(schoolShort(row, undefined, new Date(2026, 11, 17, 8, 45))).toBe('morgen frei');
    expect(schoolShort(undefined, next, now)).toBe('frei');
  });
  it('mehrere Kinder: gleiche Zeiten zusammen, sonst ohne Wiederholung', () => {
    const g = (...shorts: string[]) => schoolGroups(shorts.map((short, i) => ({ id: `k${i}`, short })));
    expect(g('morgen ab 08:00')).toEqual([{ ids: ['k0'], text: 'morgen ab 08:00' }]);
    expect(g('morgen ab 08:00', 'morgen ab 08:00')).toEqual([{ ids: ['k0', 'k1'], text: 'morgen ab 08:00' }]);
    expect(g('morgen ab 08:00', 'morgen ab 08:50').map((x) => x.text)).toEqual(['morgen 08:00', '08:50']);
    // „bis“ und „frei“ bleiben eindeutig: nichts ohne „morgen“ nach etwas von heute
    expect(g('bis 12:30', 'morgen ab 08:00', 'morgen frei').map((x) => x.text)).toEqual(['bis 12:30', 'morgen 08:00', 'morgen frei']);
  });
  it('eigener „Schulfrei“-Termin: nur für dieses Kind frei', () => {
    expect(schoolRows([plan], [allDay({ memberIds: ['kind'], local: { schoolFree: true } })], now, day)).toEqual([]);
    expect(schoolRows([plan], [allDay({ memberIds: ['anderes'], local: { schoolFree: true } })], now, day)).toHaveLength(1);
  });
});

describe('Startseite: viel Gleichzeitiges', () => {
  it('läuft mehr gleichzeitig, als Platz ist: die erste Gruppe steht trotzdem ganz da, der Rest zählt als „weitere“', () => {
    const many = ['a', 'b', 'c', 'd'].map((id) => ev(id, at(11), at(13)));
    const r = timeGroups([...many, ev('später', at(15), at(16))], now, 3);
    expect(r.groups.map((g) => g.events.length)).toEqual([4]);
    expect(r.more).toBe(1);
  });
});

describe('Startseite: bis zum nächsten Termin', () => {
  it('bis drei Stunden auf die Minute, danach in halben Stunden – nie aufgerundet', () => {
    expect(startsIn(at(12, 40), now)).toBe('in 40 Min');
    expect(startsIn(at(12, 59), now)).toBe('in 59 Min');
    expect(startsIn(at(13), now)).toBe('in 1 Std.');
    expect(startsIn(at(13, 40), now)).toBe('in 1 Std. 40 Min'); // vorher „in 2 Std.“
    expect(startsIn(at(20, 40), now)).toBe('in 8½ Std.');
  });
  it('angebrochene Minute zählt mit, nie „in 0 Min“', () => {
    expect(startsIn(new Date(+now + 30_000).toISOString(), now)).toBe('in 1 Min');
    expect(startsIn(now.toISOString(), now)).toBe('in 1 Min');
  });
});

describe('Startseite: alter Stand', () => {
  const at = new Date(2026, 11, 17, 10, 35).getTime();
  const server = { status: 500 };
  it('Rechner antwortet mit Fehler, alter Stand da ⇒ „Nicht aktuell · Stand 10:35“', () => {
    expect(staleText({ isError: true, data: [], error: server, dataUpdatedAt: at })).toBe('Nicht aktuell · Stand 10:35');
    expect(staleText({ isError: true, data: [], error: server })).toBe('Nicht aktuell');
  });
  it('kein Fehler, nichts geladen oder Rechner ganz weg (Offline-Leiste) ⇒ nichts', () => {
    expect(staleText({ isError: false, data: [], dataUpdatedAt: at })).toBeNull();
    expect(staleText({ isError: true, data: undefined, error: server })).toBeNull();
    expect(staleText({ isError: true, data: [], error: new TypeError('Failed to fetch'), dataUpdatedAt: at })).toBeNull();
  });
});

describe('Startseite: Morgen und der nächste Tag mit Terminen', () => {
  const day = (d: number, h?: number, m = 0) =>
    h === undefined ? `2026-12-${String(d).padStart(2, '0')}` : new Date(2026, 11, d, h, m).toISOString();
  const cal = (id: string, start: string, end: string, allDay = false) =>
    ({ id, title: id, start, end, allDay, memberIds: [] }) as unknown as CalendarEvent;
  const tomorrow = new Date(2026, 11, 18);
  const list = [
    cal('schwimmen', day(18, 9, 30), day(18, 10, 30)),
    cal('markt', day(18), day(19), true),
    cal('geburtstag', day(18, 15), day(18, 17)),
    cal('heute', day(17, 15), day(17, 16)),
    cal('zahnarzt', day(22, 8), day(22, 9)),
  ];
  it('Ganztägiges zuerst, dann nach Uhrzeit; andere Tage nicht', () => {
    expect(dayRows(list, tomorrow).map((r) => [r.label, r.e.id])).toEqual([
      ['ganztägig', 'markt'],
      ['09:30', 'schwimmen'],
      ['15:00', 'geburtstag'],
    ]);
  });
  it('leerer Tag: der nächste Tag mit Terminen, höchstens eine Woche voraus', () => {
    expect(dayRows(list, new Date(2026, 11, 19))).toEqual([]);
    const n = nextBusyDay(list, new Date(2026, 11, 19));
    expect(n && [n.day.getDate(), n.first.label, n.first.e.id]).toEqual([22, '08:00', 'zahnarzt']);
    expect(nextBusyDay(list, new Date(2026, 11, 19), 2)).toBeNull();
  });
});

describe('iPhone abends: Blick auf morgen', () => {
  const on = (id: string, d: number, h: number, m = 0) =>
    ({
      id,
      start: new Date(2026, 11, d, h, m).toISOString(),
      end: new Date(2026, 11, d, h + 1, m).toISOString(),
      allDay: false,
    }) as CalendarEvent;
  const all = (id: string) => ({ id, start: '2026-12-18', end: '2026-12-19', allDay: true }) as CalendarEvent;
  const flat = (events: CalendarEvent[], school: CalendarEvent[] = []) =>
    firstTomorrow(events, school, now).map((g) => `${g.label} ${g.events.map((e) => e.id).join('+')}`);

  it('Schule und der erste Termin, Gleichzeitiges zusammen; Späteres, Ganztägiges und andere Tage nicht', () => {
    const list = [on('heute', 17, 20), on('spät', 18, 19), on('arzt', 18, 8, 30), on('b', 18, 8, 30), on('übermorgen', 19, 7), all('fest')];
    expect(flat(list, [on('schule', 18, 8)])).toEqual(['08:00 schule', '08:30 arzt+b']);
    expect(flat([on('früh', 18, 6), on('x', 18, 9)], [on('schule', 18, 8)])).toEqual(['06:00 früh', '08:00 schule']);
  });
  it('morgen nichts ⇒ leer', () => {
    expect(flat([all('fest')])).toEqual([]);
    expect(flat([], [on('schule', 18, 8)])).toEqual(['08:00 schule']);
  });
});

it('„in 40 Min“ ist nur in der letzten Stunde rot', () => {
  expect([at(12), at(12, 1), at(13), at(13, 1)].map((s) => isSoon(s, now))).toEqual([false, true, true, false]);
});
