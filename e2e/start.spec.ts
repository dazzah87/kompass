// Startseite: am iPad mit Kalender die „Tafel“ (Startkarte mit den Bereichen darunter, Heute und Morgen), sonst alle
// eingeschalteten Bereiche als Kacheln; gleichzeitige Termine stehen dort unter einer Uhrzeit.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, midweek, noon, WEATHER } from './helpers.ts';
import { now } from './clock.ts';

/** Wand-iPad: 1024 × 768 im Querformat, oben 20 px Statusleiste */
const WALL = { width: 1024, height: 748 };

freshData();
test.use({ storageState: auth('admin') });

test(
  'iPad: Tafel mit Startkarte und Terminen – Bereiche (auch Aufgaben) als Zeilen, nichts scrollt',
  { tag: '@safari' },
  async ({ page }) => {
    await adminApi('/settings', { features: { home: false, contacts: true, vacation: false } }, 'PUT');
    await page.setViewportSize(IPAD);
    await page.goto('/#/start');
    for (const part of ['.bd-clock', '.bd-agenda']) await expect(page.locator(part)).toBeVisible();
    // Uhrzeit nur einmal: groß in der Startkarte; oben steht das Datum als Überschrift, das kleine Wetter fehlt dort
    await expect(page.locator('.bd-time')).toHaveCount(1);
    await expect(page.locator('.hdr .clock')).toHaveCount(0);
    await expect(page.locator('.hdr-title h1')).toHaveText(/^\S+, \d+\. \S+$/);
    await expect(page.locator('.hdr .wx-chip')).toHaveCount(0);
    // Bereiche mit Inhalt als Zeilen unter der Startkarte; „Lokales“ ohne Nummern steht nicht da
    const areas = page.locator('.bd-areas .st-tile:visible h2');
    await expect(areas).toHaveText(['Schule', 'Aufgaben', 'Listen']);
    await expect(page.locator('.bd-areas .st-contacts')).toBeHidden();
    // keine Spalte scrollt
    const overflow = () =>
      page
        .locator('.bd-side, .bd-agenda')
        .evaluateAll((els) => els.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.className));
    expect(await overflow()).toEqual([]);
    // auch am Wand-iPad (1024 × 768, abzüglich Statusleiste) nicht
    await page.setViewportSize(WALL);
    await expect(page.locator('.bd-ev').first()).toBeVisible();
    await expect.poll(overflow).toEqual([]);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await page.setViewportSize(IPAD);
    await page.locator('.bd-areas .st-head', { hasText: 'Listen' }).click();
    await expect(page).toHaveURL(/#\/lists$/);
  },
);

test('iPhone: nur eingeschaltete Bereiche als Kacheln, Kopf öffnet den Bereich', async ({ page }) => {
  await adminApi('/settings', { features: { home: false, contacts: true, vacation: false } }, 'PUT');
  await page.setViewportSize(IPHONE);
  await page.goto('/#/start');
  await expect(page.locator('.st-head h2')).toHaveText(['Heute', 'Aufgaben', 'Listen', 'Lokales']); // Schule steht in „Heute“
  await expect(page.locator('.hdr-title h1')).toHaveText(/^\S+, \d+\. \S+$/); // Datum statt „Startseite“
  await page.locator('.st-head', { hasText: 'Aufgaben' }).click();
  await expect(page).toHaveURL(/#\/chores$/);
});

test(
  'iPhone: Ganztägiges antippbar mit Person, „in 40 Min“ rot, abends der erste Termin von morgen',
  { tag: '@safari' },
  async ({ page }) => {
    // ein Tag ohne die übrigen Testtermine
    const day = new Date(+midweek() + 28 * 86400_000);
    const at = (d: number, h: number, m = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + d, h, m);
    const add = (title: string, s: Date) =>
      adminApi('/events', { title, start: s.toISOString(), end: new Date(+s + 1800_000).toISOString(), allDay: false, memberIds: ['m-1'] });
    await add('Zahnarzt', at(0, 18));
    await add('Kinderarzt', at(1, 9));
    await add('Abendessen', at(1, 19));
    const key = (d: number) => new Date(+at(d, 12)).toISOString().slice(0, 10);
    await adminApi('/events', { title: 'Projekttag', start: key(0), end: key(1), allDay: true, memberIds: ['m-1'] });
    await page.setViewportSize(IPHONE);
    await page.clock.setFixedTime(at(0, 17, 20));
    await page.goto('/#/start');
    const tile = page.locator('.st-tile').first();
    await expect(tile.locator('.st-in')).toHaveText('in 40 Min');
    await expect(tile.locator('.st-in')).toHaveClass(/soon/);
    const bar = tile.locator('.st-ev', { hasText: 'Projekttag' });
    await expect(bar).toContainText('ganztägig');
    await expect(bar.locator('.avatar')).toHaveCount(1);
    await bar.click();
    await expect(page.getByRole('dialog').getByLabel('Titel')).toHaveValue('Projekttag');
    await page.clock.setFixedTime(at(0, 21));
    await page.reload();
    await expect(tile).toContainText('Heute steht nichts mehr an');
    await expect(tile.locator('.st-in')).toHaveText('Morgen');
    await expect(tile).toContainText('Kinderarzt');
    await expect(tile).not.toContainText('Abendessen');
  },
);

test('Schultag steht in „Heute“, Tipp öffnet den Stundenplan; ohne Kalender wieder eigene Kachel', async ({ page }) => {
  await page.clock.setSystemTime(new Date(midweek().setHours(7, 0))); // vor Schulbeginn an einem Schultag
  await page.setViewportSize(IPHONE); // am iPad steht die Schule als Zeile bei den Bereichen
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
  const s = now();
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

test('Kacheln überlappen nie; „Kompakt“ unter Anzeige zeigt auch am iPad je Bereich eine Zeile', async ({ page }) => {
  await adminApi('/settings', { features: { contacts: true, vacation: true } }, 'PUT');
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Anzeige' }).click();
  await page.locator('.set-row', { hasText: 'Darstellung' }).getByRole('radio', { name: 'Kompakt' }).click();
  await page.goto('/#/start');
  const tiles = page.locator('.st-tile');
  await expect(tiles.first()).toBeVisible();
  await expect(page.locator('.bd')).toHaveCount(0); // Kacheln statt Tafel
  // nach dem Laden (Kacheln wachsen, das Raster passt sich an): keine zwei Kacheln übereinander
  const overlaps = () =>
    tiles.evaluateAll((els) => {
      const r = els.map((e) => e.getBoundingClientRect());
      return r.filter((a, i) => r.slice(i + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
        .length;
    });
  await expect(page.locator('.st-tile', { hasText: 'Lokales' })).toBeVisible();
  await expect.poll(overlaps).toBe(0);
  const chores = page.locator('.st-tile', { has: page.locator('h2', { hasText: 'Aufgaben' }) });
  await expect(chores).toHaveClass(/short/);
  await expect(chores.locator('.st-line-val')).toHaveText(/offen|erledigt/);
  await expect(chores.locator('.st-body')).toHaveCount(0);
  await adminApi('/settings', { features: { contacts: false, vacation: false } }, 'PUT');
});

test('iPad: nächster Termin hervorgehoben, Vergangenes nur als Zahl, Morgen darunter', { tag: '@safari' }, async ({ page }) => {
  await page.clock.setFixedTime(new Date(now().setHours(13, 40, 0, 0))); // „Termin 13“ ist vorbei, „Termin 14“ kommt in 20 Min
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const [today, tomorrow] = [page.locator('.bd-day').nth(0), page.locator('.bd-day').nth(1)];
  await expect(today.locator('.bd-dayhead')).toHaveText(/^Heute\d+ vorbei$/); // Termin 7 bis 13 (setup.ts) und was frühere Tests anlegten
  // „in 20 Min“ genau einmal, am nächsten Termin
  await expect(page.locator('.bd-in')).toHaveText('in 20 Min');
  await expect(today.locator('.bd-ev.next b')).toHaveText(/Termin 14/);
  await expect(today.locator('.bd-ev', { hasText: 'Termin 13' })).toHaveCount(0);
  // aus 2 m lesbar: deutlich größer als die anderen Termine und kräftig in Farbe statt nur getönt
  const look = (sel: string) =>
    today
      .locator(sel)
      .first()
      .evaluate((e) => [parseFloat(getComputedStyle(e.querySelector('b')!).fontSize), getComputedStyle(e).backgroundColor] as const);
  const [big, other] = [await look('.bd-ev.next'), await look('.bd-ev:not(.next)')];
  expect(big[0]).toBeGreaterThan(1.4 * other[0]);
  expect(big[1]).not.toBe(other[1]);
  // im Dunkeln: Titel in dunkler Schrift wie die Uhrzeit, nicht in der Personenfarbe auf derselben Farbe
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  // color-mix kommt als „color(srgb 0.07 …)“ zurück, eine einfache Farbe als „rgb(19, …)“: beides auf 0–255 bringen
  const ink = (sel: string) =>
    page.locator(`.bd-ev.next ${sel}`).evaluate((e) => {
      const c = getComputedStyle(e).color;
      return (c.match(/[\d.]+/g) ?? []).slice(0, 3).map((n) => Math.round(Number(n) * (c.startsWith('color') ? 255 : 1)));
    });
  expect(await ink('b')).toEqual(await ink('time'));
  // das mehrtägige „Ferienlager“ (setup.ts) als Schild neben „Heute“, nicht noch einmal bei Morgen
  await expect(tomorrow.locator('.bd-dayhead h2')).toHaveText('Morgen');
  const bar = page.locator('.bd-bar', { hasText: 'Ferienlager' });
  await expect(bar).toHaveCount(1);
  expect((await bar.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // voller Tag: trotzdem scrollt die Mitte nicht
  expect(await page.locator('.bd-agenda').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1024, height: 600 }); // niedrig: nicht alles passt
  // „+4 15:00 …“ nennt das Versteckte, ist groß genug zum Tippen und öffnet den Kalender
  const more = today.getByRole('button', { name: /^\+\d+ \d\d:\d\d \S/ });
  expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await more.click();
  await expect(page).toHaveURL(/#\/calendar$/);
  await page.goto('/#/start');
  // Termin antippen öffnet ihn
  await today.locator('.bd-ev.next').click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('iPad abends: heute nichts mehr ⇒ der erste Termin von morgen steht groß da, langer Titel über zwei Zeilen', async ({ page }) => {
  const d = now();
  const at = (h: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, h, 5).toISOString();
  const title = 'Schulausflug ins Naturkundemuseum mit allen Klassen';
  await adminApi('/events', { title, start: at(5), end: at(6), allDay: false, memberIds: ['m-3'] });
  await page.clock.setFixedTime(new Date(now().setHours(23, 50, 0, 0)));
  await page.setViewportSize(WALL);
  await page.goto('/#/start');
  const big = page.locator('.bd-ev.next');
  await expect(big).toHaveCount(1);
  await expect(big).toContainText('05:05 – 06:05 morgen');
  await expect(page.locator('.bd-in')).not.toHaveClass(/soon/); // Petrol, Rot erst in der letzten Stunde
  const b = big.locator('b');
  expect(Math.round((await b.boundingBox())!.height / (await b.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))))).toBe(2);
});

test('iPad: höheres Fenster zeigt mehr Termine, in keiner Größe ist etwas abgeschnitten', async ({ page }) => {
  await page.clock.setFixedTime(new Date(now().setHours(7, 10, 0, 0))); // voller Tag (Termin 7 bis 18, setup.ts)
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const rows = page.locator('.bd-ev');
  // [Breite, Höhe, Zeilen]: iPad in Safari mit Leisten, Wand-iPad, knapp vor/nach dem Sprung, iPad, iPad Pro, Hochformat
  for (const [width, height, n] of [
    [1024, 670, 5],
    [WALL.width, WALL.height, 6],
    [1180, 779, 6],
    [1180, 780, 7],
    [IPAD.width, IPAD.height, 7],
    [1366, 1024, 10],
    [820, 1180, 10],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(rows).toHaveCount(n);
    const cut = await page.locator('.bd-agenda').evaluate((e) => e.scrollHeight - e.clientHeight);
    expect(cut, `${width}×${height}`).toBeLessThanOrEqual(1);
  }
  // wenige Zeilen, aber zweimal „+2 …“ (niedriges Fenster): auch dann nichts abgeschnitten
  for (const height of [670, 640, 600]) {
    await page.setViewportSize({ width: 1024, height });
    await expect
      .poll(() => page.locator('.bd-agenda').evaluate((e) => e.scrollHeight - e.clientHeight), `Höhe ${height}`)
      .toBeLessThanOrEqual(1);
  }
});

test('iPhone: langer Titel steht über zwei Zeilen statt nach dem ersten Wort abgeschnitten', async ({ page }) => {
  await page.clock.setFixedTime(new Date(now().setHours(13, 40, 0, 0)));
  await page.setViewportSize(IPHONE);
  await page.goto('/#/start');
  const title = page.locator('.st-ev b', { hasText: 'Termin 14' });
  const [box, line] = [await title.boundingBox(), await title.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight))];
  expect(Math.round(box!.height / line)).toBe(2);
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('iPad: Zeile „Aufgaben“ der Tafel öffnet die Aufgaben', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  await expect(page.locator('.bd-areas .st-chores .st-line-val')).toContainText('offen');
  await page.locator('.bd-areas .st-head', { hasText: 'Aufgaben' }).click();
  await expect(page).toHaveURL(/#\/chores$/);
});

test('iPhone: Zeilen springen direkt – To-Do zur Liste, Person zu ihrer Spalte', async ({ page }) => {
  await page.setViewportSize(IPHONE);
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
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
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

test('Leerlauf: mit „Dann erscheint: Startseite“ landet das Gerät nach der Wartezeit auf der Startseite', async ({ page }) => {
  await adminApi('/settings', { display: { idleMinutes: 1, idleTarget: 'start' } }, 'PUT');
  await page.clock.install({ time: noon() }); // tagsüber: nachts greift der Ruhemodus statt des Leerlaufs
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(page.locator('[data-focus^="who-"]').first()).toBeVisible(); // Einstellungen geladen, Wartezeit läuft
  await page.clock.fastForward('01:05');
  await expect(page).toHaveURL(/#\/start$/);
  await adminApi('/settings', { display: { idleMinutes: 5, idleTarget: 'calendar' } }, 'PUT');
});

test('Rechner antwortet mit Fehler ⇒ Startseite zeigt „Nicht aktuell · Stand …“ statt still den alten Stand', async ({ page }) => {
  await page.setViewportSize(IPAD);
  // erst weiter, wenn der Live-Abgleich verbunden ist – sonst verpasst die Seite die Änderung unten (wackelte vorher)
  const live = page.waitForResponse((r) => r.url().endsWith('/api/stream'));
  await page.goto('/#/start');
  await live;
  const today = page.locator('.bd-agenda');
  await expect(today.locator('.bd-ev').first()).toBeVisible();
  await expect(page.locator('.st-stale')).toHaveCount(0);
  // ab jetzt scheitert das Neuladen der Termine am Server; eine Änderung vom Handy stößt es an (Live-Abgleich)
  await page.route('**/api/events?**', (r) => r.fulfill({ status: 500, json: { error: 'kaputt' } }));
  const s = now();
  s.setHours(15, 10, 0, 0);
  await adminApi('/events', {
    title: 'Neu',
    start: s.toISOString(),
    end: new Date(+s + 30 * 60_000).toISOString(),
    allDay: false,
    memberIds: ['m-2'],
  });
  await expect(today.locator('.st-stale')).toHaveText(/^Nicht aktuell · Stand \d\d:\d\d$/, { timeout: 15_000 });
  await expect(today.locator('.bd-ev').first()).toBeVisible(); // alter Stand bleibt zu sehen
});

test('Wand-iPad: auch mit allen Bereichen und Wetter bleibt alles im Bild', { tag: '@safari' }, async ({ page }) => {
  await adminApi('/settings', { features: { home: true, weather: true, contacts: true, vacation: true } }, 'PUT');
  const open = { slots: [['07:00', '20:00']], note: '' };
  await adminApi('/contacts', { kind: 'doctor', name: 'Praxis', phone: '030 1234567', openHours: Array(7).fill(open) });
  // mehr als drei Orte offen: alle zählen; der Notdienst mit Öffnungszeiten nicht
  for (const name of ['Praxis 2', 'Praxis 3', 'Praxis 4'])
    await adminApi('/contacts', { kind: 'doctor', name, phone: '030 1234567', openHours: Array(7).fill(open) });
  await adminApi('/contacts', { kind: 'emergency', name: 'Notdienst', phone: '030 7654321', openHours: Array(7).fill(open) });
  await page.clock.setSystemTime(midweek());
  const key = (days: number) => new Date(+midweek() + days * 86400_000).toISOString().slice(0, 10);
  await adminApi('/events', { title: 'Urlaub Ostsee', start: key(5), end: key(9), allDay: true, memberIds: [], vacation: true });
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
  await page.addInitScript(() => localStorage.setItem('pk.lastStation', 'info'));
  await page.setViewportSize(WALL);
  await page.goto('/#/start');
  await expect(page.locator('.bd-days li').first()).toBeVisible();
  // Sonnenbogen neben der Uhr: Zeiten vom Wetterdienst
  await expect(page.getByRole('img', { name: 'Sonnenaufgang 08:14, Sonnenuntergang 15:53' })).toBeVisible();
  // Symbole für Auf- und Untergang: nicht größer als die Uhrzeiten, gleiche Farbe
  const icons = await page.locator('.sky span svg').evaluateAll((els) =>
    els.map((e) => {
      const time = getComputedStyle(e.parentElement!);
      return e.clientHeight <= parseFloat(time.fontSize) && getComputedStyle(e).stroke === time.color;
    }),
  );
  expect(icons).toEqual([true, true]);
  // Uhr und Wetter: zwei Karten, die Uhrzeit ist das Größte auf der Seite
  await expect(page.locator('.bd-clock .bd-wx')).toHaveCount(0);
  expect(await page.locator('.bd-time').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(72);
  // Musik: eigene Karte unter den Bereichen, keine Zeile in der Liste
  await expect(page.locator('.bd-music')).toContainText('Zuletzt gehört');
  // beide Spalten gleich breit
  const [left, right] = [await page.locator('.bd-side').boundingBox(), await page.locator('.bd-agenda').boundingBox()];
  expect(Math.abs(left!.width - right!.width)).toBeLessThanOrEqual(1);
  await expect(page.locator('.bd-areas .st-tile:visible h2')).toHaveText(['Schule', 'Aufgaben', 'Listen', 'Vorfreude', 'Lokales']);
  const cut = () => page.locator('.bd-side').evaluate((e) => e.scrollHeight - e.clientHeight);
  await expect.poll(cut).toBeLessThanOrEqual(1);
  const music = (await page.locator('.bd-music').boundingBox())!;
  expect(music.y + music.height).toBeLessThanOrEqual(WALL.height);
  await expect(page.locator('.bd-areas .st-contacts')).toContainText('4 jetzt offen');
  // Wetter: Vorlesen nennt die Werte; der Fokusrahmen hebt sich von der Karte ab
  const wx = page.getByRole('button', { name: /^Wetter: -?\d+°, .+ Vorhersage zeigen$/ });
  await wx.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const ring = await wx.evaluate((e) => [getComputedStyle(e).outlineColor, getComputedStyle(e.closest('.bd-weather')!).backgroundColor]);
  expect(ring[0]).not.toBe(ring[1]);
  // niedriges Fenster (iPad in Safari mit Leisten)
  await page.setViewportSize({ width: 1024, height: 670 });
  await expect.poll(cut).toBeLessThanOrEqual(1);
  await page.setViewportSize(WALL);
  // Leiste: Neu-Knopf bleibt rund, „Neu laden“ beschriftet und gut zu treffen, nichts ragt heraus
  const size = (sel: string) => page.locator(sel).evaluate((e: HTMLElement) => [e.offsetWidth, e.offsetHeight]);
  expect(await size('.side .fab')).toEqual([56, 56]);
  await expect(page.locator('.side .side-tool')).toHaveText('Neu laden');
  expect(await size('.side .side-tool')).toEqual([96, 56]); // ganze Breite der Leiste
  expect(await page.locator('.side').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
  // Vorfreude: gekürzt wird höchstens der Name, nie „in 5 Tagen“
  const when = page.locator('.bd-areas .st-vacation .st-split > :last-child');
  await expect(when).toHaveText(/^(in \d+ Tagen|morgen)$/);
  const [w, line] = [await when.boundingBox(), await page.locator('.bd-areas .st-vacation .st-line-val').boundingBox()];
  expect(w!.x + w!.width).toBeLessThanOrEqual(line!.x + line!.width + 1);
  // Schule (bis 09:35) ist um 12 Uhr vorbei: dann zählt morgen
  await expect(page.locator('.bd-areas .st-school .st-line-val')).toHaveText(/morgen (ab \d\d:\d\d|frei)/);
});

test('Wetter: Tag antippen zeigt sein Wetter, noch einmal oder nach 30 Sekunden wieder heute', { tag: '@safari' }, async ({ page }) => {
  await adminApi('/settings', { features: { weather: true } }, 'PUT');
  await page.clock.install({ time: midweek() });
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
  await page.setViewportSize(WALL);
  await page.goto('/#/start');
  const days = page.locator('.bd-days button');
  await expect(days).toHaveCount(3);
  const picked = page.locator('.bd-days button[aria-pressed=true]');
  await expect(picked).toHaveCount(0);
  const wx = page.locator('.bd-wx');
  await expect(wx).toContainText('bis ');
  const box = (await days.nth(2).boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await days.nth(2).click();
  await expect(days.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(wx).toHaveAttribute('aria-label', /^Wetter am [A-Z][a-z]+tag: /);
  await expect(wx).toContainText('nachts');
  await expect(wx).toContainText(/^.*[A-Z][a-z]+tag: /);
  await days.nth(2).click();
  await expect(picked).toHaveCount(0);
  await days.nth(1).click();
  await expect(picked).toHaveCount(1);
  await page.clock.fastForward(31_000);
  await expect(picked).toHaveCount(0);
  await expect(wx).toContainText('bis ');
});

test('Startkarte: „Bewegung reduzieren“ ⇒ die Sonne steht sofort an ihrem Platz', async ({ page }) => {
  await adminApi('/settings', { features: { weather: true } }, 'PUT');
  await page.clock.setSystemTime(midweek());
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
  await page.setViewportSize(WALL);
  await page.goto('/#/start');
  await expect(page.locator('.sky-sun')).toBeAttached();
  await expect(page.locator('.sky animateMotion')).toHaveCount(1); // Gegenprobe
  // Dauerbewegung am Wand-iPad: genau eine je Element und außerhalb des SVG, sonst rechnet der Hauptprozessor jedes Bild
  expect(await page.locator('div > .sky-glow').evaluate((e) => getComputedStyle(e).animationName)).toBe('sky-breathe');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('.sky-sun')).toBeAttached();
  await expect(page.locator('.sky animateMotion')).toHaveCount(0);
  expect(await page.locator('.sky-glow').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
});

test('iPad: „Aufgaben“ zählt nur, was heute dran ist – eine Aufgabe für einen anderen Wochentag nicht', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/start');
  const line = page.locator('.bd-areas .st-chores .st-line-val');
  // je Person Gesicht und Zahl
  const count = line.locator('.st-who > span', { has: page.getByRole('img', { name: 'Nutzer 3' }) });
  await expect(line).toContainText('offen');
  const before = (await count.count()) ? Number.parseInt((await count.innerText()).replace(/\D/g, ''), 10) : 0;
  const add = (title: string, weekday: number) =>
    adminApi('/todos', { list: 'chores', title, memberId: 'm-3', repeat: 'weekly', remind: { weekday, time: '08:00' } });
  const today = ((noon().getDay() + 6) % 7) + 1;
  await add('Anderer Tag', (today % 7) + 1);
  await add('Heute', today);
  await page.reload();
  await expect(count).toContainText(String(before + 1));
});

test('iPhone im Querformat: Kacheln zum Scrollen statt der Tafel, die dort nicht passt', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/#/start');
  await expect(page.locator('.st-cols')).toBeVisible();
  await expect(page.locator('.bd')).toHaveCount(0);
  await page.setViewportSize(IPAD);
  await expect(page.locator('.bd')).toBeVisible(); // Gegenprobe
});

test('Tafel: Wetter und Termine fallen aus ⇒ Hinweis mit Knopf statt stiller Lücke', async ({ page }) => {
  await adminApi('/settings', { features: { weather: true } }, 'PUT');
  let down = true;
  await page.route('https://api.open-meteo.com/**', (r) => (down ? r.abort() : r.fulfill({ json: WEATHER })));
  await page.route('**/api/events?**', (r) => (down ? r.fulfill({ status: 500, json: { error: 'kaputt' } }) : r.continue()));
  await page.setViewportSize(WALL);
  await page.goto('/#/start');
  const wx = page.getByRole('button', { name: /Wetter nicht erreichbar/ });
  await expect(wx).toBeVisible({ timeout: 20_000 });
  const status = page.locator('.bd-agenda').getByRole('status');
  await expect(status).toContainText('nicht erreichbar', { timeout: 20_000 });
  down = false;
  await wx.click();
  await expect(page.locator('.bd-days li').first()).toBeVisible();
  await status.getByRole('button', { name: 'Neu laden' }).click();
  await expect(page.locator('.bd-day').first()).toBeVisible();
});

test('iPad, wenig los: Ganztägiges steht ganz lesbar in eigenen Zeilen; „später Regen“, solange es noch trocken ist', async ({ page }) => {
  await adminApi('/settings', { features: { weather: true } }, 'PUT');
  await page.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({ json: { ...WEATHER, daily: { ...WEATHER.daily, precipitation_probability_max: [98, 50, 80, 10] } } }),
  );
  const day = (n: number) => {
    const d = new Date(now().setDate(now().getDate() + n));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const long = 'Weihnachtsferien mit Oma und Opa';
  // ein ruhiger Tag in fünf Wochen: nur Ganztägiges, für alle, eine und zwei Personen
  for (const [title, memberIds] of [
    [`🎒 ${long}`, []],
    ['Urlaub von Nutzer 1', ['m-1']],
    ['Kita zu', []],
    ['Ausflug', ['m-1', 'm-2']],
  ] as const)
    await adminApi('/events', { title, start: day(35), end: day(36), allDay: true, memberIds });
  const quiet = new Date(now().setDate(now().getDate() + 35));
  await page.clock.setFixedTime(new Date(quiet.setHours(12, 0, 0, 0)));
  await page.setViewportSize(WALL);
  await page.goto('/#/start');
  const bars = page.locator('.bd-day').first().locator('.bd-bar');
  await expect(bars).toHaveCount(4);
  // Gesicht oder Familiensymbol davor: alle Titel beginnen auf einer Linie
  const starts = await bars.locator('.bd-title').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  expect(new Set(starts).size).toBe(1);
  await expect(bars.filter({ hasText: long }).locator('.bd-title')).toHaveText(long); // Emoji am Anfang entfällt
  await expect(page.locator('.bd-day').first().locator('.bd-plus')).toHaveCount(0);
  const cut = await bars.locator('.bd-title').evaluateAll((els) => els.some((e) => e.scrollWidth > e.clientWidth));
  expect(cut).toBe(false);
  expect(await page.locator('.bd-agenda').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  await expect(page.locator('.bd-wx')).toContainText('später Regen 98 %');
  await page.locator('.bd-days button').nth(1).click();
  await expect(page.locator('.bd-wx')).toContainText(/Regen 80 %/);
  await expect(page.locator('.bd-wx')).not.toContainText('später');
  await adminApi('/settings', { features: { weather: false } }, 'PUT');
});

test('„Schule“ am Wand-iPad: zwei und drei Kinder passen ganz in die Zeile, auch mit verschiedenen Zeiten', async ({ page }) => {
  const plan = (id: string, start: string) =>
    adminApi(
      `/timetables/${id}`,
      {
        periods: [{ start, end: '09:35' }],
        cells: Object.fromEntries([1, 2, 3, 4, 5].map((d) => [`${d}-0`, { subject: 'Mathe' }])),
      },
      'PUT',
    );
  await page.clock.setSystemTime(midweek()); // 12 Uhr: die Schule ist aus, morgen zählt
  await page.setViewportSize(WALL);
  const line = page.locator('.bd-areas .st-school .st-line-val');
  const over = () => line.evaluate((e) => e.scrollWidth - e.clientWidth);
  await plan('m-1', '08:00');
  await page.goto('/#/start');
  await expect(line.locator('.avatar')).toHaveCount(2);
  await expect(line).toHaveText(/^\D+ morgen ab 08:00$/); // gleiche Zeit: ein Text für beide
  expect(await over()).toBeLessThanOrEqual(0);
  await plan('m-1', '08:50');
  await page.reload();
  await expect(line).toHaveText(/^\D+ morgen 08:00\D+08:50$/);
  expect(await over()).toBeLessThanOrEqual(0);
  const third = (await adminApi('/members', { name: 'Nutzer 4' })) as { id: string };
  await plan(third.id, '07:10');
  await page.reload();
  await expect(line.locator('.avatar')).toHaveCount(3);
  await page.screenshot({ path: 'test-results/schule-drei.png' });
  expect(await over()).toBeLessThanOrEqual(0);
  const side = page.locator('.bd-side');
  expect(await side.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
});
