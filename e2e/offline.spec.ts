// Letzter Stand bei Ausfall: Kompass-Rechner nicht erreichbar ⇒ die App zeigt weiter den zuletzt geladenen Stand
// (mit Hinweis „Stand von …“), Blättern geht im Vorrat; abgemeldet ⇒ nichts bleibt auf dem Gerät.
import { LIVE_PING_MS, LIVE_STALE_MS } from '../shared/live.ts';
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, noon, preparePage, settled } from './helpers.ts';
import { now } from './clock.ts';

freshData();

const at = (daysFromToday: number, h: number) => {
  const d = now();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(h, 0, 0, 0);
  return d;
};

test.describe('Letzter Stand bei Ausfall', () => {
  test.use({ storageState: auth('admin') });

  test.beforeAll(async () => {
    await adminApi('/events', {
      title: 'Offline heute',
      start: at(0, 10).toISOString(),
      end: at(0, 11).toISOString(),
      allDay: false,
      memberIds: [],
    });
    await adminApi('/events', {
      title: 'Offline nächste Woche',
      start: at(7, 10).toISOString(),
      end: at(7, 11).toISOString(),
      allDay: false,
      memberIds: [],
    });
  });

  for (const [name, size] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`Rechner weg: letzter Stand sofort da, Hinweis, Blättern im Vorrat (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await expect(page.getByText('Offline heute').first()).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot')?.includes('Offline nächste Woche') ?? false), {
          timeout: 10_000,
        })
        .toBe(true);

      // Kompass-Rechner nicht erreichbar (keine Antwort – wie Mac im Ruhezustand)
      await page.route('**/api/**', (r) => r.abort('connectionrefused'));
      await page.reload();
      await expect(page.getByText('Offline heute').first()).toBeVisible(); // ohne Server, aus dem gemerkten Stand
      const bar = page.getByRole('button', { name: /^Getrennt · Stand \d\d:\d\d$/ });
      await expect(bar).toBeVisible({ timeout: 10_000 });
      expect(await bar.evaluate((e) => getComputedStyle(e).fontWeight), 'fett, nicht wie der blasse Titel').toBe('700');
      expect((await bar.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nichts ragt heraus').toBe(true);
      await page.screenshot({ path: `test-results/offline-${name}.png` });
      await bar.click();
      const why = page.locator('.offline-pop');
      await expect(why).toContainText('Keine Verbindung zum Kompass-Rechner');
      await expect(why).toContainText(/Stand von \d\d:\d\d Uhr/);
      await expect(why).toContainText('Tailscale an?');
      await page.screenshot({ path: `test-results/offline-offen-${name}.png` });
      await page.keyboard.press('Escape');
      await expect(why).toHaveCount(0);
      // iPad (Woche): nächste Woche nie angesehen, aber im Vorrat (2 Monate)
      if (name === 'iPad') {
        await page.getByRole('button', { name: 'Weiter' }).click();
        await expect(page.getByText('Offline nächste Woche').first()).toBeVisible();
        // Uhr, Titel, Schild und Knöpfe auf einer Mitte, in jedem Bereich (auch neben dem Datum in einer Zeile)
        for (const view of ['calendar', 'chores', 'vacation']) {
          await page.goto(`/#/${view}`);
          const mid = async (sel: string) => {
            const b = (await page.locator(sel).first().boundingBox())!;
            return b.y + b.height / 2;
          };
          const at = await mid('.hdr-right');
          for (const sel of ['.hdr-title .clock', '.hdr-title h1', '.offline-chip'])
            expect(Math.abs((await mid(sel)) - at), `${view}: ${sel}`).toBeLessThanOrEqual(1);
        }
        await page.goto('/#/calendar');
      }

      // wieder erreichbar ⇒ Hinweis verschwindet
      await page.unroute('**/api/**');
      await expect(bar).toBeHidden({ timeout: 15_000 });
    });
  }

  test('abgemeldet (z. B. Sitzung abgelaufen) ⇒ gemerkter Stand wird vom Gerät gelöscht', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot') !== null), { timeout: 10_000 }).toBe(true);
    await page.route('**/api/auth/status', (r) => r.fulfill({ json: { setupRequired: false, user: null } }));
    await page.reload();
    await expect(page.getByRole('button', { name: /Anmelden/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot'))).toBeNull();
  });

  test('„Abmelden“ unter Konto löscht den gemerkten Stand – auch ohne Verbindung bleibt nichts sichtbar', async ({ browser }) => {
    const u = (await adminApi('/users', {
      username: 'nutzer8',
      displayName: 'Nutzer 8',
      role: 'member',
      password: 'nutzer8-passwort-1',
      memberId: null,
      createPerson: false,
    })) as { id: string };
    const ctx = await browser.newContext({ viewport: IPHONE, storageState: { cookies: [], origins: [] } }); // eigenes Login, nicht das des Admins
    const page = await ctx.newPage();
    await preparePage(page);
    try {
      await page.goto('/');
      await page.evaluate(() =>
        fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'nutzer8', password: 'nutzer8-passwort-1' }),
        }),
      );
      await page.goto('/#/calendar');
      await page.reload(); // die App muss die neue Anmeldung lesen
      await expect(page.getByText('Offline heute').first()).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot')?.includes('Offline heute') ?? false), { timeout: 10_000 })
        .toBe(true);

      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Konto' }).click();
      await page.getByTestId('logout').click();
      await expect(page.getByRole('button', { name: /Anmelden/ })).toBeVisible();
      await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot'))).toBeNull();

      // Gegenprobe wie bei einem Ausfall: ohne Kompass-Rechner zeigt das Gerät keine Familiendaten mehr
      await page.route('**/api/**', (r) => r.abort('connectionrefused'));
      await page.reload();
      // fertig geladen: Anmeldestatus nach drei Wiederholungen (1 + 2 + 4 s) aufgegeben, kein gemerkter Stand
      await expect(page.getByText('Kompass-Rechner nicht erreichbar …')).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText('Ist das Gerät online und Tailscale an?')).toBeVisible(); // unterwegs der häufigste Grund
      await expect(page.getByText('Offline heute')).toHaveCount(0);
      await page.unroute('**/api/**');
    } finally {
      await ctx.close();
      await adminApi(`/users/${u.id}`, undefined, 'DELETE');
    }
  });
});

test.describe('Live-Verbindung mit Herzschlag', () => {
  test.use({ storageState: auth('admin') });
  test(
    'bleibt der Herzschlag aus (Safari hält tote Verbindungen offen), verbindet die App sich selbst neu',
    { tag: '@safari' },
    async ({ page }) => {
      await page.clock.install({ time: noon() });
      let streams = 0;
      page.on('request', (r) => {
        if (new URL(r.url()).pathname === '/api/stream') streams++;
      });
      await page.setViewportSize(IPAD);
      await page.goto('/#/calendar');
      await expect.poll(() => streams).toBe(1);
      // Uhr im Browser läuft 85 s vor, der Server pingt in Echtzeit ⇒ kein Lebenszeichen in dieser Zeit = tote Verbindung
      await page.clock.runFor(LIVE_STALE_MS + LIVE_PING_MS);
      await expect.poll(() => streams).toBe(2);
    },
  );
});

// Wand-iPad (1024 px): neben „Eltern“ ist wenig Platz – das Schild darf die Knöpfe nicht in eine zweite Zeile schieben
test.describe('Ausfall am Wand-iPad', () => {
  test.use({ storageState: auth('wall') });
  test('„Getrennt“ verschiebt nichts, die Startseite bleibt ganz sichtbar', { tag: '@safari' }, async ({ page }) => {
    await page.clock.setSystemTime(new Date(2026, 8, 24, 12, 0)); // Donnerstag, 24. September: das längste Datum
    await page.setViewportSize({ width: 1024, height: 748 });
    const views = ['start', 'calendar', 'school', 'chores', 'lists', 'settings'];
    // echte Schrift statt der breiteren Testschrift: mit ihr bräche das lange Datum schon ohne Schild um
    const nunito = () => page.addStyleTag({ content: 'html * { font-family: var(--font) !important; }' });
    const height = () => page.locator('.hdr').evaluate((e) => (e as HTMLElement).offsetHeight);
    // nur die Adresse wechseln: `goto` auf dieselbe Adresse lädt neu, dann fehlt das Schild wieder 5 s lang
    const open = (v: string) => page.evaluate((x) => void (location.hash = `#/${x}`), v);
    const before: Record<string, number> = {};
    await page.goto('/#/start');
    await nunito();
    for (const v of views) {
      await open(v);
      await expect(page.locator('.parent-chip')).toBeVisible();
      await settled(page);
      before[v] = await height();
    }
    await page.goto('/#/start');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.snapshot') !== null), { timeout: 10_000 }).toBe(true);
    await page.route('**/api/**', (r) => r.abort('connectionrefused'));
    await page.reload();
    await nunito();
    const chip = page.getByRole('button', { name: /^Getrennt · Stand/ });
    await expect(chip).toBeVisible({ timeout: 10_000 });
    await expect(chip).toContainText('Getrennt');
    await page.screenshot({ path: 'test-results/offline-wand.png' });
    for (const v of views) {
      await open(v);
      await settled(page);
      await expect(chip).toBeVisible();
      expect(await height(), v).toBe(before[v]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v).toBe(true);
    }
    expect(before.start, 'Gegenprobe: vorher eine Zeile').toBeLessThan(80);
  });
});
