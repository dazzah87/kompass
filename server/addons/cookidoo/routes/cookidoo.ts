// API: Einkaufsliste mit Cookidoo verbinden, abgleichen, trennen – nur Eltern (das Schild „Cookidoo-Sync“ sehen alle). Das Passwort geht nur an Vorwerk.
import { Hono, type Context } from 'hono';
import type { Env } from '../../../auth.ts';
import { CookidooError, login } from '../login.ts';
import { cookidooBadge } from '../../../../shared/problems.ts';
import { listOn } from '../../../../shared/features.ts';
import { cookidooHealth, cookidooStatus, resetCookidoo, syncCookidoo } from '../service.ts';
import { getDb, nowIso, save } from '../../../store.ts';
import { f, json } from '../../../validate.ts';
import { bad, manage } from '../../../routes/util.ts';
import { userText } from '../../../errorKind.ts';

/** Fehler ⇒ verständliche Antwort (nie Zugangsdaten oder Text von Vorwerk); nie 401 – das hieße für die App „Kompass-Anmeldung abgelaufen“ */
const fail = (c: Context, e: unknown) => {
  const status = e instanceof CookidooError ? e.status : 502;
  return c.json(
    { error: userText(e, CookidooError, 'Cookidoo') },
    ([400, 409, 429].includes(status) ? status : status === 401 ? 400 : 502) as 400,
  );
};

export const cookidooRoutes = new Hono<Env>()
  .get('/cookidoo', manage, (c) => c.json(cookidooStatus()))
  /** Nur „verbunden/unterbrochen“ für das Schild über der Einkaufsliste – für alle Logins, ohne Konto und Fehlertext */
  .get('/cookidoo/badge', (c) =>
    c.json({ state: listOn(getDb().settings, 'shopping') ? cookidooBadge(cookidooHealth()) : ('off' as const) }),
  )

  .post('/cookidoo/connect', manage, json({ email: f.string(), password: f.string() }), async (c) => {
    const { email = '', password = '' } = c.req.valid('json');
    const mail = email.trim();
    if (!/^[^\s@]+@[^\s@]+$/.test(mail) || mail.length > 200) return bad(c, 'Bitte die E-Mail-Adresse des Cookidoo-Kontos angeben');
    if (!password || password.length > 200) return bad(c, 'Bitte das Cookidoo-Passwort angeben');
    try {
      const secret = await login(mail, password);
      const db = getDb();
      // Gleiches Konto neu verbunden (Anmeldung abgelaufen): Verknüpfungen und abgeglichenen Stand behalten. Sonst neu
      // anfangen – dann auch ohne alte Verknüpfungen, die ohne Stand jeden Eintrag doppelt anlegen ließen.
      const same = db.cookidoo.link?.email.toLowerCase() === mail.toLowerCase();
      if (!same) for (const t of db.todos) delete t.cookidoo;
      db.cookidoo = { link: { secret, email: mail, connectedAt: nowIso() }, items: same ? db.cookidoo.items : {} };
      resetCookidoo();
      save('todos');
    } catch (e) {
      return fail(c, e);
    }
    await syncCookidoo(); // gleich abgleichen: die App zeigt danach Ergebnis oder Fehler
    return c.json(cookidooStatus());
  })

  .post('/cookidoo/sync', manage, async (c) => {
    if (!getDb().cookidoo.link) return c.json({ error: 'Nicht verbunden' }, 409);
    await syncCookidoo();
    return c.json(cookidooStatus());
  })

  /** Trennen: Anmeldung und Verknüpfungen weg, die Einträge selbst bleiben in Kompass und in Cookidoo */
  .delete('/cookidoo', manage, (c) => {
    const db = getDb();
    db.cookidoo = { link: null, items: {} };
    for (const t of db.todos) delete t.cookidoo;
    resetCookidoo();
    save('todos');
    return c.json(cookidooStatus());
  });
