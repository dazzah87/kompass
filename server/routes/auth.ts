// API: Status, Ersteinrichtung, Login/Logout, Tokens; eigenes Konto (Profil, Passwort, Sitzungen).
import { Hono, type MiddlewareHandler } from 'hono';
import type { SessionInfo } from '../../shared/types.ts';
import {
  checkLogin,
  checkSetupCode,
  clearSessionCookie,
  createSession,
  hashPassword,
  passwordProblem,
  requireRole,
  resolve,
  sameOrigin,
  revokeSessions,
  setSessionCookie,
  setupRequired,
  validUsername,
  checkCurrentPassword,
  type Env,
  sessionAlive,
} from '../auth.ts';
import { getDb, nowIso, save, uid } from '../store.ts';
import { createMember, publicUser } from '../people.ts';
import { f, json } from '../validate.ts';
import { bad, isColor, ok, str } from './util.ts';
import { DEFAULT_REMINDERS, sessionLabel, sessionName } from '../../shared/reminders.ts';
import { profileFeatures, SETUP_PROFILES } from '../../shared/setupProfiles.ts';

/** Anmelde-Daten; Passwörter gehen unverändert an die genaue Prüfung (klare Fehlermeldung) */
const LoginIn = { username: f.string(), password: f.nested<string>(), name: f.string() };
const SetupIn = {
  setupCode: f.string(),
  username: f.string(),
  displayName: f.string(),
  password: f.nested<string>(),
  profile: f.oneOf(SETUP_PROFILES),
};
const pw = (v: unknown) => (typeof v === 'string' ? v : '');

/** Nur echte Eltern-Logins: das Wand-iPad im Eltern-Modus (2 Min. PIN) darf keinen Jahres-Token anlegen
 *  und nicht das Passwort des Wand-Logins ändern – beides überdauert den Eltern-Modus */
const notWall: MiddlewareHandler<Env> = async (c, next) =>
  c.get('user').role === 'display' ? c.json({ error: 'Keine Berechtigung' }, 403) : next();

export const authRoutes = new Hono<Env>()
  // ---------- Oeffentlich: Status, Ersteinrichtung, Login ----------
  .get('/auth/status', (c) => {
    const r = resolve(c);
    return c.json({ setupRequired: setupRequired(), user: r ? publicUser(r.user) : null });
  })
  /** Legt den Superadmin an. Nur solange es noch kein Konto gibt und nur mit dem Code aus dem Server-Log. */
  .post('/auth/setup', json(SetupIn), async (c) => {
    if (!setupRequired()) return c.json({ error: 'Bereits eingerichtet' }, 409);
    const b = c.req.valid('json');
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
      id: uid(),
      username,
      displayName: str(b.displayName, 40) || username,
      role: 'admin' as const,
      memberId: null,
      createdAt: nowIso(),
      lastLoginAt: nowIso(),
      onboardedAt: nowIso(),
      passwordHash: await hashPassword(pw(b.password)),
      reminders: { ...DEFAULT_REMINDERS },
    };
    // Zwei gleichzeitige Anfragen: waehrend des Hashens kann schon ein Admin entstanden sein
    if (!setupRequired()) return c.json({ error: 'Bereits eingerichtet' }, 409);
    getDb().users.push(user);
    // Profil gewählt („Wofür nutzt ihr Kompass?“) ⇒ passende Bereiche; ohne Angabe bleiben die Standards
    if (b.profile) {
      getDb().settings.features = { ...getDb().settings.features, ...profileFeatures(b.profile) };
      save('settings');
    }
    const { token } = createSession(user, 'session', sessionName(c.req.header('user-agent') ?? ''));
    setSessionCookie(c, token, user);
    save('users');
    return c.json({ ok: true, user: publicUser(user) });
  })
  .post('/auth/login', json(LoginIn), async (c) => {
    const b = c.req.valid('json');
    const r = await checkLogin(c, str(b.username, 32).toLowerCase(), pw(b.password));
    if (!r.ok)
      return c.json(
        { error: r.retryAfter ? 'Zu viele Versuche' : 'Benutzername oder Passwort falsch', retryAfter: r.retryAfter },
        r.retryAfter ? 429 : 401,
      );
    const { token } = createSession(r.user, 'session', sessionName(c.req.header('user-agent') ?? ''));
    setSessionCookie(c, token, r.user);
    return c.json({ ok: true, user: publicUser(r.user) });
  })
  /** Fuer native Apps / Kurzbefehle: Login -> Bearer-Token (statt Cookie). */
  .post('/auth/token', json(LoginIn), async (c) => {
    const b = c.req.valid('json');
    const r = await checkLogin(c, str(b.username, 32).toLowerCase(), pw(b.password));
    if (!r.ok) return c.json({ error: 'Login fehlgeschlagen', retryAfter: r.retryAfter }, r.retryAfter ? 429 : 401);
    const { token, session } = createSession(r.user, 'token', str(b.name, 60) || 'App');
    return c.json({ token, id: session.id, user: publicUser(r.user) });
  })
  .post('/auth/logout', (c) => {
    // Fremde Seiten dürfen niemanden abmelden (CSRF) – wie bei allen anderen schreibenden Anfragen mit Cookie
    if (!sameOrigin(c)) return c.json({ error: 'Anfrage von fremder Seite blockiert' }, 403);
    const r = resolve(c);
    if (r) {
      getDb().sessions = getDb().sessions.filter((s) => s.id !== r.session.id);
      save(); // betrifft nur diesen Login – keine Live-Meldung an andere Geräte
    }
    clearSessionCookie(c);
    return ok(c);
  })

  // ---------- Eigenes Konto (angemeldet) ----------
  .get('/me', (c) => c.json(publicUser(c.get('user'))))
  /** Eigenes Profil: Name, Emoji, Farbe der eigenen Person. Legt die Person an, falls noch keine verknuepft ist. */
  .put('/me/profile', requireRole('admin', 'member'), json({ name: f.string(), emoji: f.string(), color: f.string() }), (c) => {
    const b = c.req.valid('json');
    const user = c.get('user');
    const db = getDb();
    let m = db.members.find((x) => x.id === user.memberId);
    if (!m) {
      if (db.members.length >= 10) return bad(c, 'Maximal 10 Personen'); // wie POST /members
      m = createMember(str(b.name, 30) || user.displayName);
      user.memberId = m.id;
    }
    delete m.placeholder; // bearbeitet ⇒ keine Platzhalter-Person mehr
    if (str(b.name, 30)) {
      m.name = str(b.name, 30);
      user.displayName = m.name;
    }
    if (b.emoji !== undefined) m.emoji = str(b.emoji, 8); // '' = keins gewählt ⇒ freies Tier-Symbol
    if (isColor(b.color)) m.color = b.color.toLowerCase();
    save('members', 'users');
    return c.json({ user: publicUser(user), member: m });
  })
  .post('/me/onboarded', (c) => {
    c.get('user').onboardedAt = nowIso();
    save('users');
    return c.json(publicUser(c.get('user')));
  })
  .put(
    '/me/password',
    requireRole('admin', 'member'),
    notWall,
    json({ current: f.nested<string>(), next: f.nested<string>() }),
    async (c) => {
      const b = c.req.valid('json');
      const user = c.get('user');
      const check = await checkCurrentPassword(c, user, pw(b.current));
      if (!check.ok) {
        return check.retryAfter
          ? c.json(
              { error: `Zu viele Versuche – bitte in ${Math.ceil(check.retryAfter / 60)} Min. erneut`, retryAfter: check.retryAfter },
              429,
            )
          : c.json({ error: 'Aktuelles Passwort falsch' }, 403);
      }
      const pwErr = passwordProblem(b.next);
      if (pwErr) return bad(c, pwErr);
      const old = user.passwordHash;
      const hash = await hashPassword(pw(b.next));
      // Währenddessen zurückgesetzt oder dieses Gerät abgemeldet: das gilt, nicht die noch laufende Änderung
      if (user.passwordHash !== old || !sessionAlive(c.get('session').id))
        return c.json({ error: 'Der Login wurde gerade geändert – bitte neu anmelden' }, 409);
      user.passwordHash = hash;
      revokeSessions(user.id, c.get('session').id); // andere Geraete abmelden
      save('users');
      return ok(c);
    },
  )
  .get('/me/sessions', (c) => {
    const me = c.get('user');
    const cur = c.get('session').id;
    const list: SessionInfo[] = getDb()
      .sessions.filter((s) => s.userId === me.id)
      .map((s) => ({
        id: s.id,
        kind: s.kind,
        name: s.kind === 'session' ? sessionLabel(s) : s.name,
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        expiresAt: s.expiresAt,
        current: s.id === cur,
      }));
    return c.json(list);
  })
  .delete('/me/sessions/:id', notWall, (c) => {
    const me = c.get('user');
    getDb().sessions = getDb().sessions.filter((s) => !(s.userId === me.id && s.id === c.req.param('id')));
    save(); // betrifft nur diesen Login – keine Live-Meldung an andere Geräte
    return ok(c);
  })
  .post('/me/tokens', requireRole('admin', 'member'), notWall, json({ name: f.string() }), (c) => {
    const b = c.req.valid('json');
    const { token, session } = createSession(c.get('user'), 'token', str(b.name, 60) || 'API-Token');
    return c.json({ token, id: session.id }, 201);
  });
