// API: Familien-Einstellungen (Wand-Display: nur Design) und Personen.
import { Hono } from 'hono';
import { parseBirthday } from '../../shared/birthdays.ts';
import { mergeSettings } from '../../shared/settings.ts';
import type { Env } from '../auth.ts';
import { createMember, dateKey, getDb, save } from '../store.ts';
import { removePhoto } from './photos.ts';
import { bad, body, isColor, manage, notFound, str } from './util.ts';

/** Familienweite Einstellungen und Personen */
export const hasParentLogin = (memberId: string) => getDb().users.some((u) => u.memberId === memberId && u.role !== 'display');

export const familyRoutes = new Hono<Env>();

familyRoutes.get('/settings', (c) => c.json(getDb().settings));
familyRoutes.put('/settings', async (c) => {
  // Das Wand-Display darf nur das Design umschalten
  getDb().settings = mergeSettings(getDb().settings, await body(c), c.get('user').role === 'display');
  save('settings');
  return c.json(getDb().settings);
});

/** Personen; `parent` (nicht gespeichert) = hat einen Eltern-Login – bekommt z. B. keinen Stundenplan angeboten */
familyRoutes.get('/members', (c) => c.json(getDb().members.map((m) => ({ ...m, parent: hasParentLogin(m.id) }))));

familyRoutes.post('/members', manage, async (c) => {
  const b = await body(c);
  const name = str(b.name, 30);
  if (!name) return bad(c, 'Name erforderlich');
  if (getDb().members.length >= 10) return bad(c, 'Maximal 10 Personen');
  const m = createMember(name, str(b.emoji, 8) || '🙂');
  if (isColor(b.color)) m.color = b.color.toLowerCase();
  save('members');
  return c.json(m, 201);
});

familyRoutes.patch('/members/:id', manage, async (c) => {
  const m = getDb().members.find((x) => x.id === c.req.param('id'));
  if (!m) return notFound(c);
  const b = await body(c);
  if (str(b.name, 30)) m.name = str(b.name, 30);
  if (isColor(b.color)) m.color = b.color.toLowerCase();
  if (str(b.emoji, 8)) m.emoji = str(b.emoji, 8);
  if (b.birthday !== undefined) {
    const bd = parseBirthday(b.birthday, dateKey(new Date()));
    if (!bd.ok) return bad(c, 'Geburtsdatum ungültig (nicht in der Zukunft)');
    if (bd.v) m.birthday = bd.v; else delete m.birthday;
  }
  save('members', 'events');
  return c.json(m);
});

/** Person loeschen: Termine/Aufgaben bleiben (werden "Familie"), Kalender-Konten der Person werden entfernt. */
familyRoutes.delete('/members/:id', manage, (c) => {
  const db = getDb();
  const id = c.req.param('id');
  db.members = db.members.filter((m) => m.id !== id);
  removePhoto(id);
  db.calendars = db.calendars.filter((k) => k.memberId !== id);
  db.accounts = db.accounts.filter((a) => a.memberId !== id);
  db.timetables = db.timetables.filter((t) => t.memberId !== id);
  for (const list of [db.todos, db.users] as { memberId: string | null }[][]) {
    list.forEach((x) => { if (x.memberId === id) x.memberId = null; });
  }
  db.events.forEach((e) => { e.memberIds = e.memberIds.filter((m) => m !== id); });
  // Sterne und Stufe gehoeren zur Person
  db.todoLog = db.todoLog.filter((l) => l.memberId !== id);
  delete db.starTotals[id];
  delete db.rankSeen[id];
  save('members', 'todos', 'events', 'calendars', 'users', 'timetables');
  return c.json({ ok: true });
});

