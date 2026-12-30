import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { addItems, forgetPaths } from '../api.ts';
import { forgetDiscovery, requestIdOf } from '../login.ts';
import { cookidooStatus, syncCookidoo } from '../service.ts';
import { fakeFetch, ok, type Seen } from '../../../fakeFetch.ts';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, flush, getDb } from '../../../store.ts';
import { testApp } from '../../../test-utils.ts';
import { bugText } from '../../../errorKind.ts';

const CIAM = 'https://ciam.prod.cookidoo.vorwerk-digital.com';
const LIST = 'https://cookidoo.de/shopping/de-DE';
const redirect = (location: string, cookie?: string) =>
  new Response(null, { status: 302, headers: { location, ...(cookie ? { 'set-cookie': cookie } : {}) } });

/** Cookidoo zum Nachstellen: Liste im Speicher, Anmeldung wie bei Vorwerk (Formular, Weiterleitungen, Code, Tokens) */
function cookidoo(password = 'geheim', addBroken: boolean | 'noIds' = false) {
  const list = {
    additionalItems: [{ id: 'x1', name: 'Eier', isOwned: false }],
    recipes: [
      {
        title: 'Kuchen',
        recipeIngredientGroups: [{ id: 'g1', ingredientNotation: 'Mehl', isOwned: false, quantity: { value: 200 }, unitNotation: 'g' }],
      },
    ],
  };
  let state = '';
  let n = 0;
  const seen = fakeFetch([
    [
      /GET .*openid-configuration$/,
      () => ok({ authorization_endpoint: `${CIAM}/oauth2/authorize`, token_endpoint: `${CIAM}/oauth2/token` }),
    ],
    [
      /GET .*\/oauth2\/authorize\?/,
      (s) => {
        state = new URL(s.url).searchParams.get('state')!;
        return redirect('/login-page', 'sid=abc; Path=/; HttpOnly');
      },
    ],
    [/GET .*\/login-page$/, () => new Response('<form><input type="hidden" name="requestId" value="req-1"></form>', { status: 200 })],
    [
      /POST .*\/login-srv\/login$/,
      (s) =>
        new URLSearchParams(s.body).get('password') === password && s.headers.cookie === 'sid=abc'
          ? redirect('/oauth2/continue')
          : new Response('falsch', { status: 200 }),
    ],
    [/GET .*\/oauth2\/continue$/, () => redirect(`com.vorwerk.cookidoo://code-grant?code=c1&state=${state}`)],
    [/POST .*\/oauth2\/token$/, () => ok({ access_token: 'at', refresh_token: 'rt', expires_in: 43200 })],
    [/GET .*\/shopping\/\.well-known\/home$/, () => ok({ _links: { 'pantry:home': { href: 'https://cookidoo.de/shopping/{lang}' } } })],
    [/GET https:\/\/cookidoo\.de\/shopping\/de-DE$/, () => ok(list)],
    [
      /POST .*additional-items\/add$/,
      (s) => {
        const names = (JSON.parse(s.body) as { itemsValue: string[] }).itemsValue;
        const data = names.map((name) => ({ id: `n${++n}`, name, isOwned: false }));
        list.additionalItems.push(...data);
        if (addBroken === 'noIds') return ok({ data: data.map(({ name }) => ({ name })) });
        return addBroken ? new Response('<html>Wartung</html>', { status: 200 }) : ok({ data });
      },
    ],
    [
      /POST .*additional-items\/ownership\/edit$/,
      (s) => {
        for (const x of (JSON.parse(s.body) as { additionalItems: { id: string; isOwned: boolean }[] }).additionalItems)
          list.additionalItems.find((a) => a.id === x.id)!.isOwned = x.isOwned;
        return ok({ data: [] });
      },
    ],
    [
      /POST .*additional-items\/remove$/,
      (s) => {
        const ids = (JSON.parse(s.body) as { additionalItemIDs: string[] }).additionalItemIDs;
        list.additionalItems = list.additionalItems.filter((a) => !ids.includes(a.id));
        return new Response(null, { status: 204 });
      },
    ],
  ]);
  return { list, seen };
}
const shopping = () =>
  getDb()
    .todos.filter((t) => t.list === 'shopping')
    .map((t) => `${t.title}${t.done ? ' ✓' : ''}${t.cookidoo ? ` [${t.cookidoo}]` : ''}`);

describe('API: Cookidoo', () => {
  let t: ReturnType<typeof testApp>;
  let admin: string;
  beforeEach(async () => {
    t = testApp();
    admin = await t.setupAdmin();
    forgetDiscovery();
    forgetPaths();
    getDb().settings.features.shopping = true;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('Verbinden: Passwort falsch ⇒ 400, nichts gespeichert; richtig ⇒ Tokens (ohne Passwort) und erster Abgleich in beide Richtungen', async () => {
    const { list, seen } = cookidoo();
    const wrong = await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'falsch' } });
    expect(wrong).toMatchObject({ status: 400, json: { error: 'E-Mail oder Passwort stimmt nicht' } });
    expect(getDb().cookidoo.link).toBeNull();

    const r = await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ connected: true, email: 'nutzer1@example.org', error: null, reconnect: false });
    expect(getDb().cookidoo.link?.secret).toMatchObject({ accessToken: 'at', refreshToken: 'rt' });
    expect(JSON.stringify(getDb().cookidoo)).not.toContain('geheim');
    const token = seen.find((s: Seen) => s.url.endsWith('/oauth2/token'))!;
    expect(new URLSearchParams(token.body).get('code_verifier')).toBeTruthy();
    // Startdaten „Milch“, „Brot“ gehen zu Cookidoo; „Eier“ und die Zutat kommen nach Kompass
    expect(shopping()).toEqual(['Milch [a:n1]', 'Brot [a:n2]', 'Eier [a:x1]', 'Mehl (200 g) [i:g1]']);
    expect(list.additionalItems.map((a) => a.name)).toEqual(['Eier', 'Milch', 'Brot']);
    expect(seen.find((s) => s.url.startsWith(LIST))!.headers.authorization).toBe('Bearer at');
  });

  it('Hinzufügen ohne lesbare Antwort ⇒ Fehler sichtbar statt still unverknüpft', async () => {
    cookidoo('geheim', true);
    const r = await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    expect(r.json).toMatchObject({ connected: true, error: 'Cookidoo hat das Hinzufügen nicht bestätigt' });
    expect(shopping()).toEqual(['Milch', 'Brot', 'Eier [a:x1]', 'Mehl (200 g) [i:g1]']);
  });

  it('Hinzufügen bestätigt ohne Nummern ⇒ nächster Abgleich verknüpft nach Namen, nichts doppelt', async () => {
    const { list } = cookidoo('geheim', 'noIds');
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    expect(shopping()).toEqual(['Milch', 'Brot', 'Eier [a:x1]', 'Mehl (200 g) [i:g1]']);
    await syncCookidoo();
    expect(shopping()).toEqual(['Milch [a:n1]', 'Brot [a:n2]', 'Eier [a:x1]', 'Mehl (200 g) [i:g1]']);
    expect(list.additionalItems.map((a) => a.name)).toEqual(['Eier', 'Milch', 'Brot']);
    await syncCookidoo();
    expect(list.additionalItems).toHaveLength(3);
  });

  it('Programmfehler in Kompass ⇒ eigener Text, nicht „Cookidoo nicht erreichbar“', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ status: 200, ok: true })),
    ); // Antwort ohne Kopfzeilen ⇒ TypeError in Kompass
    await syncCookidoo();
    await syncCookidoo();
    const r = await t.call('GET', '/cookidoo', { cookie: admin });
    expect(r.json).toMatchObject({ error: bugText('Cookidoo') });
    expect(warn).toHaveBeenCalledTimes(1); // nicht jede Minute dieselbe Zeile
    warn.mockRestore();
  });

  it('Störung und ihr Ende stehen je einmal im Protokoll, nicht bei jedem Abgleich', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    onTestFinished(() => {
      warn.mockRestore();
      log.mockRestore();
    });
    fakeFetch([[/.*/, () => new Response('kaputt', { status: 500 })]]);
    await syncCookidoo();
    await syncCookidoo();
    const { error } = (await t.call('GET', '/cookidoo', { cookie: admin })).json as { error: string };
    expect(error).toBeTruthy();
    expect(warn.mock.calls).toEqual([[`[cookidoo] ${error}`]]);
    cookidoo();
    await syncCookidoo();
    await syncCookidoo();
    expect(log.mock.calls).toEqual([['[cookidoo] Abgleich klappt wieder']]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('Abhaken und Löschen in Kompass kommen in Cookidoo an; Abhaken in Cookidoo kommt in Kompass an', async () => {
    const { list } = cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const milk = getDb().todos.find((x) => x.title === 'Milch')!;
    const eggs = getDb().todos.find((x) => x.title === 'Eier')!;
    expect((await t.call('PATCH', `/todos/${milk.id}`, { cookie: admin, body: { done: true } })).status).toBe(200);
    expect((await t.call('DELETE', `/todos/${eggs.id}`, { cookie: admin })).status).toBe(200);
    list.additionalItems.find((a) => a.name === 'Brot')!.isOwned = true;
    const r = await t.call('POST', '/cookidoo/sync', { cookie: admin });
    expect(r.json.error).toBeNull();
    expect(list.additionalItems.map((a) => `${a.name}${a.isOwned ? ' ✓' : ''}`)).toEqual(['Milch ✓', 'Brot ✓']);
    expect(shopping()).toEqual(['Milch ✓ [a:n1]', 'Brot ✓ [a:n2]', 'Mehl (200 g) [i:g1]']);
  });

  it('unbekanntes Format ⇒ Fehler, Kompass bleibt unverändert', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const before = shopping();
    fakeFetch([[/GET https:\/\/cookidoo\.de\/shopping\/de-DE$/, ok({ items: [] })]]);
    await syncCookidoo();
    expect(shopping()).toEqual(before);
    expect((await t.call('GET', '/cookidoo', { cookie: admin })).json.error).toBe('Cookidoo-Einkaufsliste hat ein unbekanntes Format');
  });

  it('abgelaufene Anmeldung ⇒ Hinweis „neu verbinden“, kein weiterer Abgleich; Trennen löst die Verknüpfungen', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    getDb().cookidoo.link!.secret.expiresAt = 0;
    const seen = fakeFetch([[/POST .*\/oauth2\/token$/, () => new Response('{"error":"invalid_grant"}', { status: 400 })]]);
    const r = await t.call('POST', '/cookidoo/sync', { cookie: admin });
    expect(r.json).toMatchObject({ reconnect: true, error: 'Cookidoo-Anmeldung abgelaufen – bitte neu verbinden' });
    await syncCookidoo();
    expect(seen).toHaveLength(1);
    const off = await t.call('DELETE', '/cookidoo', { cookie: admin });
    expect(off.json).toMatchObject({ connected: false, reconnect: false });
    expect(getDb().todos.some((x) => x.cookidoo)).toBe(false);
    expect(shopping()).toContain('Milch');
  });

  it('Anmeldung abgelaufen ⇒ Hinweis am Zahnrad; Neu verbinden mit gleichem Konto legt nichts doppelt an', async () => {
    const first = cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const before = shopping();
    getDb().cookidoo.link!.secret.expiresAt = 0;
    fakeFetch([[/POST .*\/oauth2\/token$/, () => new Response('{"error":"invalid_grant"}', { status: 400 })]]);
    await syncCookidoo();
    const problems = (await t.call('GET', '/problems', { cookie: admin })).json as { id: string; action: string; title: string }[];
    expect(problems).toContainEqual(
      expect.objectContaining({ id: 'cookidoo', action: 'features', title: 'Cookidoo: Anmeldung abgelaufen' }),
    );
    cookidoo().list.additionalItems = first.list.additionalItems; // dieselbe Liste bei Cookidoo
    const r = await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'Nutzer1@example.org', password: 'geheim' } });
    expect(r.json).toMatchObject({ reconnect: false, error: null });
    expect(shopping()).toEqual(before);
    expect(((await t.call('GET', '/problems', { cookie: admin })).json as { id: string }[]).some((p) => p.id === 'cookidoo')).toBe(false);
  });

  it('anderes Konto verbunden ⇒ alte Verknüpfungen weg, gleichnamige Einträge neu verknüpft statt doppelt', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const { list } = cookidoo();
    list.additionalItems = [{ id: 'y1', name: 'Milch', isOwned: false }];
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer2@example.org', password: 'geheim' } });
    expect(shopping().filter((x) => x.startsWith('Milch'))).toEqual(['Milch [a:y1]']);
    expect(shopping().filter((x) => x.startsWith('Eier'))).toHaveLength(1);
  });

  it('Eintrag ohne lesbaren Namen ⇒ Fehler, verknüpfte Einträge bleiben in Kompass', async () => {
    const { list } = cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const before = shopping();
    (list.recipes[0]!.recipeIngredientGroups[0] as Record<string, unknown>).ingredientNotation = undefined;
    await syncCookidoo();
    expect(shopping()).toEqual(before);
    expect((await t.call('GET', '/cookidoo', { cookie: admin })).json.error).toBe('Cookidoo-Einkaufsliste hat ein unbekanntes Format');
  });

  it('Abgleich ohne Änderung schreibt db.json nicht neu', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    await syncCookidoo(); // Stand nach dem ersten Abgleich festhalten
    flush();
    const file = join(DATA_DIR, 'db.json');
    const before = statSync(file).mtimeMs;
    await syncCookidoo();
    await new Promise((r) => setTimeout(r, 400)); // gebündeltes Speichern wartet 300 ms
    expect(statSync(file).mtimeMs).toBe(before);
  });

  it('während des Abrufs mit einem anderen Konto verbunden: die alte Liste kommt nicht mehr an, gleich danach die neue', async () => {
    const { list } = cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const real = globalThis.fetch;
    let first = true;
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (first && input.endsWith('/shopping/de-DE')) {
        first = false;
        list.additionalItems = [{ id: 'alt', name: 'Nur im alten Konto', isOwned: false }];
        const old = await real(input, init);
        list.additionalItems = [{ id: 'neu', name: 'Im neuen Konto', isOwned: false }];
        const db = getDb();
        db.todos = db.todos.filter((x) => x.list !== 'shopping');
        db.cookidoo = { link: { ...db.cookidoo.link!, email: 'nutzer2@example.org' }, items: {} };
        return old;
      }
      return real(input, init);
    });
    await syncCookidoo();
    expect(shopping().join()).toContain('Im neuen Konto');
    expect(shopping().join()).not.toContain('Nur im alten Konto');
  });

  it('Anmeldung gewechselt, während eine Anfrage der alten scheitert: Fehler zählt nicht für die neue', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    const real = globalThis.fetch;
    let first = true;
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
      if (!first || !input.endsWith('/shopping/de-DE')) return real(input, init);
      first = false;
      const db = getDb();
      db.cookidoo = { link: { ...db.cookidoo.link!, email: 'nutzer2@example.org' }, items: {} };
      return Promise.reject(new TypeError('fetch failed'));
    });
    await syncCookidoo();
    expect(cookidooStatus()).toMatchObject({ connected: true, error: null, reconnect: false });
  });

  it('Konto gewechselt, während der Token erneuert wird: der Auftrag des alten Kontos geht nicht mit dem neuen hinaus', async () => {
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    getDb().cookidoo.link!.secret.expiresAt = 0;
    const real = globalThis.fetch;
    const sent: string[] = [];
    vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
      if (input.endsWith('/oauth2/token')) {
        const db = getDb();
        const link = db.cookidoo.link!;
        const secret = { ...link.secret, accessToken: 'neu', expiresAt: Date.now() + 3_600_000 };
        db.cookidoo = { link: { ...link, email: 'nutzer2@example.org', secret }, items: {} };
      }
      if (input.endsWith('/additional-items/add')) sent.push(new Headers(init?.headers).get('authorization')!);
      return real(input, init);
    });
    await expect(addItems(['Brot'])).rejects.toThrow('Anmeldung gewechselt');
    expect(sent).toEqual([]);
  });

  it('Schild „Cookidoo-Sync“: auch das Wand-iPad sieht den Zustand, aber weder Konto noch Fehlertext', async () => {
    const wall = await t.userCookie(admin, 'wand', 'display');
    const badge = async () => (await t.call('GET', '/cookidoo/badge', { cookie: wall.cookie })).json;
    expect(await badge()).toEqual({ state: 'off' });
    cookidoo();
    await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'nutzer1@example.org', password: 'geheim' } });
    expect(await badge()).toEqual({ state: 'on' });
    getDb().cookidoo.link!.secret.expiresAt = 0;
    fakeFetch([[/POST .*\/oauth2\/token$/, () => new Response('{"error":"invalid_grant"}', { status: 400 })]]);
    await syncCookidoo();
    expect(await badge()).toEqual({ state: 'paused' });
    getDb().settings.features.shopping = false;
    expect(await badge()).toEqual({ state: 'off' });
  });

  it('nur Eltern; Eingaben werden geprüft', async () => {
    const kid = await t.userCookie(admin, 'wand', 'display');
    expect((await t.call('GET', '/cookidoo', { cookie: kid.cookie })).status).toBe(403);
    expect((await t.call('POST', '/cookidoo/connect', { cookie: admin, body: { email: 'keine-mail', password: 'x' } })).status).toBe(400);
    expect((await t.call('POST', '/cookidoo/sync', { cookie: admin })).status).toBe(409);
  });

  it('requestId aus dem Anmeldeformular, auch in anderer Reihenfolge', () => {
    expect(requestIdOf('<input value="0b6c2f3e-1111-2222-3333-444455556666" name="requestId">')).toBe(
      '0b6c2f3e-1111-2222-3333-444455556666',
    );
    expect(() => requestIdOf('<form></form>')).toThrow('geändert');
  });
});
