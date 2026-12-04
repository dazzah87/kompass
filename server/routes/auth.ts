// API: Status, Ersteinrichtung, Login/Logout, Tokens; eigenes Konto (Profil, Passwort, Sitzungen).
import { Hono } from 'hono';
import type { SessionInfo } from '../../shared/types.ts';
import {
  checkLogin, checkSetupCode, clearSessionCookie, createSession, hashPassword, passwordProblem, requireRole, resolve,
  revokeSessions, setSessionCookie, setupRequired, validUsername, verifyPassword, type Env,
} from '../auth.ts';
import { createMember, getDb, nowIso, publicUser, save, uid } from '../store.ts';
import { bad, body, isColor, str } from './util.ts';
import { DEFAULT_REMINDERS } from '../../shared/reminders.ts';

export const authRoutes = new Hono<Env>();

// ---------- Oeffentlich: Status, Ersteinrichtung, Login ----------

authRoutes.get('/auth/status', (c) => {
  const r = resolve(c);
  return c.json({ setupRequired: setupRequired(), user: r ? publicUser(r.user) : null });
});

/** Legt den Superadmin an. Nur solange es noch kein Konto gibt und nur mit dem Code aus dem Server-Log. */
authRoutes.post('/auth/setup', async (c) => {
  if (!setupRequired()) return c.json({ error: 'Bereits eingerichtet' }, 409);
  const b = await body(c);
  const code = checkSetupCode(c, str(b.setupCode, 40));
  if (!code.ok) {
    return code.retryAfter
      ? c.json({ error: 'Zu viele Versuche', retryAfter: code.retryAfter }, 429)
      : c.json({ error: 'Einrichtungscode falsch (steht im Server-Log)' }, 403);
  }
  const username = str(b.username, 32).toLowerCase();
  if (!validUsername(username)) return bad(c, 'Benutzername: 3–32 Zeichen, a–z, 0–9, . _ -');
  const pwErr = passwordProblem(b.password);
  if (pwErr) return bad(c, pwErr);
  const user = {
    id: uid(), username, displayName: str(b.displayName, 40) || username, role: 'admin' as const, memberId: null,
    createdAt: nowIso(), lastLoginAt: nowIso(), onboardedAt: nowIso(), passwordHash: await hashPassword(b.password), reminders: { ...DEFAULT_REMINDERS },
  };
  // Zwei gleichzeitige Anfragen: waehrend des Hashens kann schon ein Admin entstanden sein
  if (!setupRequired()) return c.json({ error: 'Bereits eingerichtet' }, 409);
  getDb().users.push(user);
  const { token } = createSession(user, 'session', str(c.req.header('user-agent'), 60));
  setSessionCookie(c, token, user);
  save('users');
  return c.json({ ok: true, user: publicUser(user) });
});

authRoutes.post('/auth/login', async (c) => {
  const b = await body(c);
  const r = await checkLogin(c, str(b.username, 32).toLowerCase(), typeof b.password === 'string' ? b.password : '');
  if (!r.ok) return c.json({ error: r.retryAfter ? 'Zu viele Versuche' : 'Benutzername oder Passwort falsch', retryAfter: r.retryAfter }, r.retryAfter ? 429 : 401);
  const { token } = createSession(r.user, 'session', str(c.req.header('user-agent'), 60));
  setSessionCookie(c, token, r.user);
  return c.json({ ok: true, user: publicUser(r.user) });
});

/** Fuer native Apps / Kurzbefehle: Login -> Bearer-Token (statt Cookie). */
authRoutes.post('/auth/token', async (c) => {
  const b = await body(c);
  const r = await checkLogin(c, str(b.username, 32).toLowerCase(), typeof b.password === 'string' ? b.password : '');
  if (!r.ok) return c.json({ error: 'Login fehlgeschlagen', retryAfter: r.retryAfter }, r.retryAfter ? 429 : 401);
  const { token, session } = createSession(r.user, 'token', str(b.name, 60) || 'App');
  return c.json({ token, id: session.id, user: publicUser(r.user) });
});

authRoutes.post('/auth/logout', (c) => {
  const r = resolve(c);
  if (r) {
    getDb().sessions = getDb().sessions.filter((s) => s.id !== r.session.id);
    save();
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

// ---------- Eigenes Konto (angemeldet) ----------

authRoutes.get('/me', (c) => c.json(publicUser(c.get('user'))));

/** Eigenes Profil: Name, Emoji, Farbe der eigenen Person. Legt die Person an, falls noch keine verknuepft ist. */
authRoutes.put('/me/profile', requireRole('admin', 'member'), async (c) => {
  const b = await body(c);
  const user = c.get('user');
  const db = getDb();
  let m = db.members.find((x) => x.id === user.memberId);
  if (!m) {
    m = createMember(str(b.name, 30) || user.displayName);
    user.memberId = m.id;
  }
  if (str(b.name, 30)) { m.name = str(b.name, 30); user.displayName = m.name; }
  if (str(b.emoji, 8)) m.emoji = str(b.emoji, 8);
  if (isColor(b.color)) m.color = b.color.toLowerCase();
  save('members', 'users');
  return c.json({ user: publicUser(user), member: m });
});

authRoutes.post('/me/onboarded', (c) => {
  c.get('user').onboardedAt = nowIso();
  save('users');
  return c.json(publicUser(c.get('user')));
});

authRoutes.put('/me/password', requireRole('admin', 'member'), async (c) => {
  const b = await body(c);
  const user = c.get('user');
  if (!(await verifyPassword(String(b.current ?? ''), user.passwordHash))) return c.json({ error: 'Aktuelles Passwort falsch' }, 403);
  const pwErr = passwordProblem(b.next);
  if (pwErr) return bad(c, pwErr);
  user.passwordHash = await hashPassword(b.next);
  revokeSessions(user.id, c.get('session').id); // andere Geraete abmelden
  save('users');
  return c.json({ ok: true });
});

authRoutes.get('/me/sessions', (c) => {
  const me = c.get('user');
  const cur = c.get('session').id;
  const list: SessionInfo[] = getDb().sessions.filter((s) => s.userId === me.id).map((s) => ({
    id: s.id, kind: s.kind, name: s.name, createdAt: s.createdAt, lastSeenAt: s.lastSeenAt, expiresAt: s.expiresAt, current: s.id === cur,
  }));
  return c.json(list);
});

authRoutes.delete('/me/sessions/:id', (c) => {
  const me = c.get('user');
  getDb().sessions = getDb().sessions.filter((s) => !(s.userId === me.id && s.id === c.req.param('id')));
  save();
  return c.json({ ok: true });
});

authRoutes.post('/me/tokens', requireRole('admin', 'member'), async (c) => {
  const b = await body(c);
  const { token, session } = createSession(c.get('user'), 'token', str(b.name, 60) || 'API-Token');
  return c.json({ token, id: session.id }, 201);
});
