// API: Logins verwalten und Sicherungs-Export – nur Superadmin.
import { Hono } from 'hono';
import { latestBackupAt } from '../backup.ts';
import { deviceList } from '../devices.ts';
import { jobList } from '../jobs.ts';
import { usageList } from '../featureUse.ts';
import { storageStatus } from '../storageSize.ts';
import { today } from '../config.ts';
import type { SystemStatus } from '../../shared/types.ts';
import { APP_SLUG, APP_VERSION } from '../../shared/app.ts';
import type { Role } from '../../shared/types.ts';
import { clearSessionCookie, hashPassword, passwordProblem, revokeSessions, validUsername, type Env } from '../auth.ts';
import { DATA_DIR, DB_VERSION, getDb, nowIso, save, uid } from '../store.ts';
import { createMember, publicUser } from '../people.ts';
import { f, json } from '../validate.ts';
import { adminOnly, bad, memberRef, notFound, ok, str } from './util.ts';
import { backupStatus } from '../problems.ts';
import { DEFAULT_REMINDERS } from '../../shared/reminders.ts';

const ROLES: Role[] = ['admin', 'member', 'display'];
/** Eingaben eines Logins – Rolle und Passwort gehen unverändert an die genaue Prüfung (klare Fehlermeldung) */
const UserIn = {
  username: f.string(),
  displayName: f.string(),
  role: f.nested<Role>(),
  password: f.nested<string>(),
  memberId: f.ref(),
  createPerson: f.boolean(),
};

const adminCount = () => getDb().users.filter((u) => u.role === 'admin').length;

export const adminRoutes = new Hono<Env>()
  .get('/users', adminOnly, (c) => c.json(getDb().users.map(publicUser)))
  /** Neues Login. Ohne memberId wird fuer Eltern automatisch eine Person mit freier Pastellfarbe angelegt. */
  .post('/users', adminOnly, json(UserIn), async (c) => {
    const b = c.req.valid('json');
    const username = str(b.username, 32).toLowerCase();
    if (!validUsername(username)) return bad(c, 'Benutzername: 3–32 Zeichen, a–z, 0–9, . _ -');
    if (getDb().users.some((u) => u.username === username)) return bad(c, 'Benutzername schon vergeben');
    if (!b.role || !ROLES.includes(b.role)) return bad(c, 'Rolle ungültig');
    const pwErr = passwordProblem(b.password);
    if (pwErr || typeof b.password !== 'string') return bad(c, pwErr ?? 'Passwort fehlt');
    const displayName = str(b.displayName, 40) || username;
    let memberId = memberRef(b.memberId);
    if (memberId && getDb().users.some((u) => u.memberId === memberId)) return bad(c, 'Diese Person hat schon ein Login');
    if (!memberId && b.role !== 'display' && b.createPerson !== false) {
      if (getDb().members.length >= 10) return bad(c, 'Maximal 10 Personen'); // wie POST /members
      memberId = createMember(displayName).id;
    }
    const user = {
      id: uid(),
      username,
      displayName,
      role: b.role,
      memberId,
      createdAt: nowIso(),
      lastLoginAt: null,
      onboardedAt: null,
      passwordHash: await hashPassword(b.password),
      reminders: { ...DEFAULT_REMINDERS },
    };
    getDb().users.push(user);
    save('users', 'members');
    return c.json(publicUser(user), 201);
  })
  .patch('/users/:id', adminOnly, json(UserIn), async (c) => {
    const user = getDb().users.find((u) => u.id === c.req.param('id'));
    if (!user) return notFound(c);
    const b = c.req.valid('json');
    // erst alles prüfen, dann schreiben: sonst blieben Teil-Änderungen (z. B. Rolle) trotz Fehlermeldung im Speicher
    const target = 'memberId' in b ? memberRef(b.memberId) : user.memberId;
    if ('memberId' in b && target && getDb().users.some((u) => u.id !== user.id && u.memberId === target))
      return bad(c, 'Diese Person hat schon ein Login');
    if (b.role !== undefined) {
      if (!ROLES.includes(b.role)) return bad(c, 'Rolle ungültig');
      if (user.role === 'admin' && b.role !== 'admin' && adminCount() <= 1) return bad(c, 'Mindestens ein Admin muss bleiben');
    }
    if (b.password !== undefined) {
      const pwErr = passwordProblem(b.password);
      if (pwErr || typeof b.password !== 'string') return bad(c, pwErr ?? 'Passwort fehlt');
    }
    const hash = typeof b.password === 'string' ? await hashPassword(b.password) : null;
    if (str(b.displayName, 40)) user.displayName = str(b.displayName, 40);
    user.memberId = target;
    if (b.role !== undefined) {
      user.role = b.role;
      // Wand-Display bekommt keine Erinnerungen und kann Geraete nicht verwalten
      if (user.role === 'display') getDb().pushSubs = getDb().pushSubs.filter((s) => s.userId !== user.id);
    }
    if (hash) {
      user.passwordHash = hash;
      revokeSessions(user.id, user.id === c.get('user').id ? c.get('session').id : undefined);
    }
    save('users');
    return c.json(publicUser(user), 200);
  })
  .delete('/users/:id', adminOnly, (c) => {
    const id = c.req.param('id');
    if (id === c.get('user').id) return bad(c, 'Du kannst dich nicht selbst löschen');
    getDb().users = getDb().users.filter((u) => u.id !== id);
    getDb().pushSubs = getDb().pushSubs.filter((s) => s.userId !== id);
    revokeSessions(id);
    save('users');
    return ok(c);
  })
  .post('/users/:id/revoke', adminOnly, (c) => {
    // „Abmelden“ meldet alle Geräte des Logins ab – beim eigenen Login auch dieses (sonst geschieht sichtbar nichts)
    const id = c.req.param('id');
    revokeSessions(id);
    if (id === c.get('user').id) clearSessionCookie(c);
    return ok(c);
  })
  /** Stand der Sicherung am zweiten Ort (für Hinweis und Einstellungen → Verwaltung) */
  .get('/admin/backup', adminOnly, (c) => c.json(backupStatus()))
  /** Zustand (Einstellungen → Verwaltung): letzte tägliche Sicherung, Hintergrundaufgaben, angemeldete Geräte mit App-Stand */
  .get('/admin/status', adminOnly, (c) =>
    c.json({
      localBackupAt: latestBackupAt(DATA_DIR),
      devices: deviceList(c.get('session').id),
      jobs: jobList(),
      usage: usageList(),
      storage: storageStatus(),
    } satisfies SystemStatus),
  )
  /** Sicherung als Download. Ohne Passwort-Hashes und Sitzungen; Kalender-Links sind enthalten (vertraulich!). */
  .get('/admin/export', adminOnly, (c) => {
    // Push-Schluessel und Geraete-Adressen sind Zugangsdaten -> nie exportieren
    const { sessions: _s, users, accounts, vapid: _v, pushSubs: _p, parentPin: _pin, plex, cookidoo, ...rest } = getDb();
    c.header('Content-Disposition', `attachment; filename="${APP_SLUG}-backup-${today()}.json"`);
    // Zugangsdaten verbundener Konten werden nie exportiert
    return c.json({
      ...rest,
      version: DB_VERSION,
      appVersion: APP_VERSION,
      users: users.map(publicUser),
      accounts: accounts.map(({ secret: _x, ...a }) => a),
      // Plex und Cookidoo liegen im Speicher entschlüsselt (server/store.ts) ⇒ Schlüssel hier entfernen
      plex: plex && { url: plex.url, connectedAt: plex.connectedAt },
      cookidoo: { ...cookidoo, link: cookidoo.link && { email: cookidoo.link.email, connectedAt: cookidoo.link.connectedAt } },
      exportedAt: nowIso(),
    });
  });
