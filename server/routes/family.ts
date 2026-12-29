// API: Familien-Einstellungen (Wand-Display: nur Design) und Personen.
import { lockedWall, parentUse } from '../elevation.ts';
import { Hono } from 'hono';
import { parseBirthday } from '../../shared/birthdays.ts';
import { mergeSettings } from '../../shared/settings.ts';
import { isAutoFeature } from '../../shared/featureUse.ts';
import { markUsed, noteSwitchedOn } from '../featureUse.ts';
import type { SettingsPatch } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { today } from '../config.ts';
import { getDb, save } from '../store.ts';
import { createMember, hasParentLogin } from '../people.ts';
import { f, json, whole } from '../validate.ts';
import { removePhoto } from './photos.ts';
import { withoutMember, withoutSource } from '../../shared/eventPeople.ts';
import { ridesWithoutMember, ridesWithoutSource } from '../../shared/rides.ts';
import { invalidate } from '../calendar.ts';
import { clearCache } from '../sync/service.ts';
import { clearStars } from '../stars.ts';
import { withoutPerson } from '../../shared/todos.ts';
import { setLeave } from '../../shared/leave.ts';
import { adminOnly, bad, isColor, manage, notFound, ok, str } from './util.ts';

/** Eingaben einer Person (`birthday`: YYYY-MM-DD; null oder "" löscht) */
const MemberIn = {
  name: f.string(),
  emoji: f.string(),
  color: f.string(),
  birthday: f.nullableString(),
  relative: f.boolean(),
};

export const familyRoutes = new Hono<Env>()
  .get('/settings', (c) => c.json(getDb().settings))
  // Ausführliche Prüfung in mergeSettings; das Wand-Display darf nur das Design umschalten
  .put('/settings', whole<SettingsPatch>(), (c) => {
    const patch = c.req.valid('json');
    // nur das Design umschalten dürfen auch Kinder – das verlängert den Eltern-Modus nicht
    if (Object.keys(patch).some((k) => k !== 'theme')) parentUse(c);
    const before = { ...getDb().settings.features };
    getDb().settings = mergeSettings(getDb().settings, patch, lockedWall(c.get('user'), c.get('session'))); // Wand-iPad: nur Design, außer im Eltern-Modus
    noteSwitchedOn(before);
    save('settings');
    return c.json(getDb().settings);
  })

  /** Bereich geöffnet (Leiste) – zählt als benutzt; vier Wochen ohne ⇒ ausgeblendet (server/featureUse.ts). Alle dürfen melden. */
  .post('/usage', json({ feature: f.string() }), (c) => {
    const { feature } = c.req.valid('json');
    if (!isAutoFeature(feature)) return bad(c, 'Unbekannter Bereich');
    markUsed(feature);
    return ok(c);
  })

  /** Personen; `parent` (nicht gespeichert) = hat einen Eltern-Login – bekommt z. B. keinen Stundenplan angeboten */
  .get('/members', (c) => c.json(getDb().members.map((m) => ({ ...m, parent: hasParentLogin(m.id) }))))

  .post('/members', manage, json(MemberIn), (c) => {
    const b = c.req.valid('json');
    const name = str(b.name, 30);
    if (!name) return bad(c, 'Name erforderlich');
    if (getDb().members.length >= 10) return bad(c, 'Maximal 10 Personen');
    const m = createMember(name, str(b.emoji, 8));
    if (isColor(b.color)) m.color = b.color.toLowerCase();
    save('members');
    return c.json(m, 201);
  })

  .patch('/members/:id', manage, json(MemberIn), (c) => {
    const m = getDb().members.find((x) => x.id === c.req.param('id'));
    if (!m) return notFound(c);
    const b = c.req.valid('json');
    const wasPlaceholder = m.placeholder; // bearbeitet ⇒ keine Platzhalter-Person mehr (kann damit zum Kind werden)
    delete m.placeholder;
    if (str(b.name, 30)) m.name = str(b.name, 30);
    if (isColor(b.color)) m.color = b.color.toLowerCase();
    if (b.emoji !== undefined) m.emoji = str(b.emoji, 8); // '' = keins gewählt ⇒ freies Tier-Symbol
    if (b.birthday !== undefined) {
      const bd = parseBirthday(b.birthday, today());
      if (!bd.ok) return bad(c, 'Geburtsdatum ungültig (nicht in der Zukunft)');
      if (bd.v) m.birthday = bd.v;
      else delete m.birthday;
    }
    // Verwandte (z. B. Großeltern): zählen nie als Kind; false entfernt das Feld
    if (b.relative !== undefined) {
      if (b.relative) m.relative = true;
      else delete m.relative;
    }
    // „Verwandte“ ändert „Mein Tag“, Sterne und Stundenplan – offene Geräte sollen das sofort sehen
    save('members', 'events', ...(b.relative !== undefined || wasPlaceholder ? (['todos', 'timetables'] as const) : []));
    return c.json(m, 200);
  })

  /** Urlaubstage (nur Verwalter): Anspruch je Jahr und/oder Resturlaub, der im Jahr `year` dazukommt */
  .put('/members/:id/leave', adminOnly, json({ days: f.number(), year: f.number(), carry: f.number() }), (c) => {
    const m = getDb().members.find((x) => x.id === c.req.param('id'));
    if (!m) return notFound(c);
    const r = setLeave(m.leave, c.req.valid('json'), Number(today().slice(0, 4)));
    if (!r.ok) return bad(c, r.error);
    if (r.v) m.leave = r.v;
    else delete m.leave;
    save('members');
    return c.json(m, 200);
  })

  /** Person loeschen: Termine/Aufgaben bleiben (werden "Familie"), Kalender-Konten der Person werden entfernt. */
  .delete('/members/:id', manage, (c) => {
    const db = getDb();
    const id = c.req.param('id');
    db.members = db.members.filter((m) => m.id !== id);
    removePhoto(id);
    // Konten und Kalender-Links der Person fallen weg – samt ihrer „Für wen?“-Wahlen und Zwischenspeicher
    for (const k of db.calendars.filter((x) => x.memberId === id)) {
      db.eventPeople = withoutSource(db.eventPeople, k.id);
      db.eventRides = ridesWithoutSource(db.eventRides, k.id);
      invalidate(k.id);
    }
    for (const a of db.accounts.filter((x) => x.memberId === id)) {
      db.eventPeople = withoutSource(db.eventPeople, a.id);
      db.eventRides = ridesWithoutSource(db.eventRides, a.id);
      clearCache(a.id);
    }
    db.calendars = db.calendars.filter((k) => k.memberId !== id);
    db.accounts = db.accounts.filter((a) => a.memberId !== id);
    db.eventPeople = withoutMember(db.eventPeople, id);
    db.eventRides = ridesWithoutMember(db.eventRides, id);
    db.timetables = db.timetables.filter((t) => t.memberId !== id);
    db.users.forEach((u) => {
      if (u.memberId === id) u.memberId = null;
    });
    db.todos.forEach((t) => withoutPerson(t, id));
    db.events.forEach((e) => {
      e.memberIds = e.memberIds.filter((m) => m !== id);
    });
    clearStars(id, false); // Sterne, Stufe und Eingelöstes gehören zur Person
    delete db.settings.todos.weekGoals[id]; // ebenso das Wochenziel …
    delete db.settings.todos.kidViews[id]; // … und die Ansicht von „Mein Tag“
    db.contacts.forEach((k) => {
      k.memberIds = k.memberIds.filter((m) => m !== id);
    });
    db.calendars.forEach((k) => {
      k.memberIds = k.memberIds.filter((m) => m !== id);
    });
    save('members', 'todos', 'events', 'calendars', 'users', 'timetables', 'rewards', 'contacts', 'settings');
    return ok(c);
  });
