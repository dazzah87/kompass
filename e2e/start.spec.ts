// Entwurf Startseite: alle eingeschalteten Bereiche als Kacheln; gleichzeitige Termine stehen unter einer Uhrzeit.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, midweek, noon } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

test('Startseite zeigt nur eingeschaltete Bereiche, Kopf öffnet den Bereich', { tag: '@safari' }, async ({ page }) => {
  await adminApi('/settings', { features: { home: false, contacts: true, vacation: false } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const heads = page.locator('.st-head h2');
  await expect(heads).toHaveText(['Heute', 'Aufgaben', 'Listen', 'Lokales']); // Schule steht in „Heute“
  // Uhrzeit und Datum nur einmal: in der Kopfzeile, das Datum in derselben Zeile wie die große Uhr
  await expect(page.locator('.clock')).toHaveCount(1);
  await expect(page.locator('.hdr-date')).toHaveCount(1);
  const [clock, date] = [await page.locator('.hdr-title .clock').boundingBox(), await page.locator('.hdr-title .st-date').boundingBox()];
  expect(date!.x).toBeGreaterThan(clock!.x + clock!.width);
  expect(date!.y).toBeLessThan(clock!.y + clock!.height);
  await page.locator('.st-head', { hasText: 'Aufgaben' }).click();
  await expect(page).toHaveURL(/#\/chores$/);
});

test('Schultag steht in „Heute“, Tipp öffnet den Stundenplan; ohne Kalender wieder eigene Kachel', async ({ page }) => {
  await page.clock.setSystemTime(new Date(midweek().setHours(7, 0))); // vor Schulbeginn an einem Schultag
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const row = page.locator('.st-ev', { hasText: 'Schule' });
  await expect(row).toContainText(/\d+ Std\. · bis \d\d:\d\d/);
  await row.click();
  await expect(page).toHaveURL(/#\/school$/);
  await adminApi('/settings', { features: { calendar: false } }, 'PUT');
  await page.goto('/#/start');
  await expect(page.locator('.st-head h2').first()).toHaveText('Schule');
  await adminApi('/settings', { features: { calendar: true } }, 'PUT');
});

test('gleichzeitige Termine unter einer Uhrzeit, auch am iPhone', async ({ page }) => {
  const s = new Date();
  s.setHours(12, 30, 0, 0); // nach „Termin 12“ (läuft um 12:00), vor den übrigen Testterminen
  const e = new Date(+s + 60 * 60_000);
  for (const [title, who] of [
    ['Fußball', 'm-3'],
    ['Elternabend', 'm-2'],
  ] as const)
    await adminApi('/events', { title, start: s.toISOString(), end: e.toISOString(), allDay: false, memberIds: [who] });
  await page.setViewportSize(IPHONE);
  await page.goto('/#/start');
  const group = page.locator('.st-group', { has: page.locator('.st-time', { hasText: '12:30' }) });
  await expect(group.locator('.st-ev b')).toHaveText(['Fußball', 'Elternabend']);
  await group.locator('.st-ev', { hasText: 'Fußball' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('Kacheln überlappen nie; „Kompakt“ unter Anzeige zeigt je Bereich eine Zeile', async ({ page }) => {
  await adminApi('/settings', { features: { contacts: true, vacation: true } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const tiles = page.locator('.st-tile');
  await expect(tiles.first()).toBeVisible();
  // nach dem Laden (Kacheln wachsen, das Raster passt sich an): keine zwei Kacheln übereinander
  const overlaps = () =>
    tiles.evaluateAll((els) => {
      const r = els.map((e) => e.getBoundingClientRect());
      return r.filter((a, i) => r.slice(i + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
        .length;
    });
  await expect(page.locator('.st-tile', { hasText: 'Lokales' })).toBeVisible();
  await expect.poll(overlaps).toBe(0);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Anzeige' }).click();
  await page.locator('.set-row', { hasText: 'Darstellung' }).getByRole('radio', { name: 'Kompakt' }).click();
  await page.goto('/#/start');
  const chores = page.locator('.st-tile', { has: page.locator('h2', { hasText: 'Aufgaben' }) });
  await expect(chores).toHaveClass(/short/);
  await expect(chores.locator('.st-line-val')).toHaveText(/offen|erledigt/);
  await expect(chores.locator('.st-body')).toHaveCount(0);
  await adminApi('/settings', { features: { contacts: false, vacation: false } }, 'PUT');
});

test('iPad: „Heute“ links groß mit nächstem Termin, leere Bereiche als eine Zeile am Ende', { tag: '@safari' }, async ({ page }) => {
  await adminApi('/settings', { features: { contacts: true, vacation: true } }, 'PUT');
  // Keine Schulferien vorgeben: in GitHub holt der Server echte Ferien, und vor Weihnachten wäre „Vorfreude“ sonst nicht leer
  await adminApi('/test/holidays', []);
  await page.clock.setFixedTime(new Date(new Date().setHours(13, 20, 0, 0))); // „Termin 13“ läuft, „Termin 14“ kommt in 40 Min
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const today = page.locator('.st-tile.st-calendar');
  // „in 40 Min“ genau einmal, als Chip direkt vor dem nächsten Termin
  await expect(today.locator('.st-in')).toHaveText('in 40 Min');
  const next = today.locator('.st-in + .st-group');
  await expect(next.locator('.st-time')).toHaveText('14:00');
  await expect(next.locator('.st-ev b')).toHaveText(/Termin 14/);
  // darunter Morgen: das mehrtägige „Ferienlager“ (setup.ts) als ganztags
  await expect(today.locator('.st-day h3')).toHaveText(/^Morgen · /);
  await expect(today.locator('.st-mini', { hasText: 'Ferienlager' }).locator('time')).toHaveText('ganztags');
  // „Heute“ links über zwei Spalten, die nächste Kachel rechts daneben; Wetter nur oben in der Kopfzeile
  const chores = page.locator('.st-tile.st-chores');
  const [t, c] = [await today.boundingBox(), await chores.boundingBox()];
  expect(t!.x + t!.width).toBeLessThanOrEqual(c!.x);
  expect(t!.width).toBeGreaterThan(c!.width * 1.8);
  await expect(page.locator('.st-tile.st-start')).toHaveCount(0);
  // leerer Bereich: nur Kopf mit Kurzsatz (Lokales ohne Nummern; Vorfreude nicht – je nach Datum stehen dort Schulferien)
  const contacts = page.locator('.st-tile.st-contacts');
  await expect(contacts).toHaveClass(/idle/);
  await expect(contacts.locator('.st-line-val')).toHaveText('noch keine Nummern');
  await expect(contacts.locator('.st-body')).toHaveCount(0);
  await contacts.locator('.st-head').click();
  await expect(page).toHaveURL(/#\/contacts$/);
  await adminApi('/settings', { features: { contacts: false, vacation: false } }, 'PUT');
});

test('Zeilen springen direkt: To-Do zur Liste, Person zu ihrer Spalte', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  await page.getByRole('button', { name: /^To-Do:/ }).click();
  await expect(page).toHaveURL(/#\/lists$/);
  await expect(page.locator('[data-focus="list-todo"]')).toHaveClass(/focus-flash/);
  await page.goto('/#/start');
  await page.getByRole('button', { name: /^Aufgaben von Nutzer 3:/ }).click();
  await expect(page).toHaveURL(/#\/chores$/);
  await expect(page.locator('[data-focus="who-m-3"]')).toHaveClass(/focus-flash/);
});

test('iPhone: Wetter oben in der Kopfzeile statt als Kachel; Musik bietet den zuletzt gehörten Sender an', async ({ page }) => {
  await adminApi('/settings', { features: { home: true, weather: true } }, 'PUT');
  const daily = { time: ['2026-12-17', '2026-12-18'], weather_code: [3, 3], temperature_2m_max: [5.2, 6], temperature_2m_min: [-1.1, 2] };
  await page.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({
      json: {
        current: { temperature_2m: 3.4, apparent_temperature: 1, weather_code: 3, is_day: 1, wind_speed_10m: 10 },
        daily: { ...daily, precipitation_probability_max: [20, 50], sunrise: ['2026-12-17T08:14'], sunset: ['2026-12-17T15:53'] },
      },
    }),
  );
  await page.addInitScript(() => localStorage.setItem('pk.lastStation', 'info'));
  await page.setViewportSize(IPHONE);
  await page.goto('/#/start');
  await expect(page.locator('.hdr .wx-chip')).toBeVisible();
  await expect(page.locator('.st-tile.st-start')).toHaveCount(0);
  const music = page.locator('.st-tile.st-home');
  await expect(music).toContainText('Zuletzt gehört');
  await expect(music.getByRole('button', { name: 'rbb24 Inforadio abspielen' })).toBeEnabled();
  await adminApi('/settings', { features: { home: false, weather: false } }, 'PUT');
});

test('Leerlauf: mit „Zurück zu Startseite“ landet das Gerät nach der Wartezeit auf der Startseite', async ({ page }) => {
  await adminApi('/settings', { display: { idleMinutes: 1, idleTarget: 'start' } }, 'PUT');
  await page.clock.install({ time: noon() }); // tagsüber: nachts greift der Ruhemodus statt des Leerlaufs
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(page.locator('[data-focus^="who-"]').first()).toBeVisible(); // Einstellungen geladen, Wartezeit läuft
  await page.clock.fastForward('01:05');
  await expect(page).toHaveURL(/#\/start$/);
  await adminApi('/settings', { display: { idleMinutes: 5, idleTarget: 'calendar' } }, 'PUT');
});

test('Rechner antwortet mit Fehler ⇒ Kachel zeigt „Nicht aktuell · Stand …“ statt still den alten Stand', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const today = page.locator('.st-tile', { has: page.locator('h2', { hasText: 'Heute' }) });
  await expect(today.locator('.st-ev').first()).toBeVisible();
  await expect(page.locator('.st-stale')).toHaveCount(0);
  // ab jetzt scheitert das Neuladen der Termine am Server; eine Änderung vom Handy stößt es an (Live-Abgleich)
  await page.route('**/api/events?**', (r) => r.fulfill({ status: 500, json: { error: 'kaputt' } }));
  const s = new Date();
  s.setHours(15, 10, 0, 0);
  await adminApi('/events', {
    title: 'Neu',
    start: s.toISOString(),
    end: new Date(+s + 30 * 60_000).toISOString(),
    allDay: false,
    memberIds: ['m-2'],
  });
  await expect(today.locator('.st-stale')).toHaveText(/^Nicht aktuell · Stand \d\d:\d\d$/, { timeout: 15_000 });
  await expect(today.locator('.st-ev').first()).toBeVisible(); // alter Stand bleibt zu sehen
});
