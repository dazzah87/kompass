// Kalender: Ansichten (Tag, Woche, 2 Wochen, Monat, iPhone-Liste), Termine anlegen/ziehen/wischen, Überschneidungen, Karte.
import { join } from 'node:path';
import {
  test,
  expect,
  auth,
  IPAD,
  IPAD_PORTRAIT,
  IPHONE,
  chooseView,
  gridToTop,
  addEventToday,
  adminApi,
  expectTidyHeader,
  freshData,
  noon,
  WEATHER,
  trackFetches,
  fetchCount,
} from './helpers.ts';
import { UNDO_MS } from '../src/lib/undo.ts';

freshData();
// Jeder Test beginnt mit demselben Datenstand: Termine früherer Tests (gleiche Uhrzeit, Überschneidungen) machten
// Ergebnisse sonst von Reihenfolge, Wochentag und Aufteilung der Tests in GitHub abhängig
test.beforeEach(async () => {
  await adminApi('/test/reset');
});

test.describe('Kalender', () => {
  test.use({ storageState: auth('admin') });

  test('iPhone: Woche und 2 Wochen als KW, ohne abgeschnittene Kopfzeile', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    const text = page.locator('.period-btn .period-text');
    await expect(text).toHaveText(/^KW \d+$/); // statt Datum, das am iPhone abgeschnitten wurde
    await expect(page.getByRole('button', { name: /^Zeitraum \d+\..*– Ansicht wählen$/ })).toBeVisible(); // vorgelesen: voller Zeitraum
    await expectTidyHeader(page);
    await chooseView(page, '2 Wochen');
    await expect(text).toHaveText(/^KW \d+–\d+$/);
    await expectTidyHeader(page);
    await page.locator('.nav-btn', { hasText: 'Schule' }).click();
    await expectTidyHeader(page);
  });

  for (const width of [375, 390, 402])
    test(`iPhone ${width}: Zeitraum auch mit Wetter ungekürzt`, { tag: '@safari' }, async ({ page }) => {
      await adminApi('/settings', { features: { weather: true } }, 'PUT');
      await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/#/calendar');
      await expect(page.locator('.hdr .wx-chip')).toBeVisible();
      await expectTidyHeader(page);
      for (const view of ['Tag', 'Monat', '2 Wochen']) {
        await chooseView(page, view);
        await expectTidyHeader(page);
      }
    });

  test('iPhone: Liste öffnet mit „Heute“ ohne verblassten ersten Termin; beim Hineinscrollen kommt die weiche Kante', async ({ page }) => {
    // Sonntag: sechs Tage liegen über „Heute“ – die Liste ist also sicher gescrollt
    const sunday = noon();
    sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7));
    await page.clock.setSystemTime(sunday);
    await page.setViewportSize({ ...IPHONE, height: 500 });
    await adminApi('/events', {
      title: 'Langer Sonntag',
      start: new Date(new Date(sunday).setHours(13)).toISOString(),
      end: new Date(new Date(sunday).setHours(14)).toISOString(),
      allDay: false,
      memberIds: [],
    });
    for (let h = 14; h < 22; h++)
      await adminApi('/events', {
        title: `Sonntag ${h}`,
        start: new Date(new Date(sunday).setHours(h)).toISOString(),
        end: new Date(new Date(sunday).setHours(h, 30)).toISOString(),
        allDay: false,
        memberIds: [],
      });
    await page.goto('/#/calendar');
    const list = page.locator('.agenda');
    await expect(list.locator('.ag-day.today .ag-item').first()).toBeVisible();
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(50);
    await expect(list).toHaveClass(/sh-down/);
    await expect(list).not.toHaveClass(/sh-up/);
    await list.hover();
    await page.mouse.wheel(0, 60);
    await expect(list).toHaveClass(/sh-up/);
  });

  test('iPhone: Tagesliste bleibt beim Minutentakt, wo man hingescrollt hat', { tag: '@safari' }, async ({ page }) => {
    await page.clock.install({ time: noon() });
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    const list = page.locator('.agenda');
    await expect(list.locator('.ag-head.today')).toBeVisible();
    const box = (await list.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -10_000); // selbst nach oben scrollen
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
    await page.clock.runFor(2 * 60_000);
    expect(await list.evaluate((el) => el.scrollTop)).toBe(0);
  });

  test('Woche ruhiger: Termine getönt, laufender Termin voll in Farbe, heutige Spalte getönt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    // seit 20 Min., noch 40 Min. (Uhr im Browser, unabhängig von der Zeitzone des Rechners)
    const h = await page.evaluate(() => {
      const d = new Date(Date.now() - 20 * 60_000);
      return [d.getHours(), d.getMinutes()];
    });
    const id = await addEventToday(page, 'Läuft gerade', h[0]!, h[1]!, 60, ['m-1']);
    const running = page.locator('.blk.running');
    await expect(running.filter({ hasText: 'Läuft gerade' })).toBeVisible();
    await expect(running.filter({ hasText: 'Läuft gerade' })).toHaveAttribute('aria-current', 'time'); // auch für VoiceOver
    await expect(page.locator('.blk.running', { hasText: 'Termin 7 ' })).toHaveCount(0); // vorbei: nur getönt
    await expect(page.locator('.tg-body .tcol.today')).toHaveCount(1);
    // Jetzt-Linie liegt über dem laufenden Termin, nicht dahinter
    const z = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((el) => Number(getComputedStyle(el).zIndex));
    expect(await z('.tcol.today .nowline')).toBeGreaterThan(await z('.tcol.today .blk.running'));
    // getönt = heller als die volle Personenfarbe, laufend = volle Farbe
    const bg = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(await bg('.blk:not(.running)')).not.toBe(await bg('.blk.running'));
    await page.screenshot({ path: 'test-results/woche-ruhiger-ipad.png' });
    await page.setViewportSize(IPHONE);
    await expect(page.locator('.ag-day.today .ag-item.running', { hasText: 'Läuft gerade' })).toBeVisible();
    await page.screenshot({ path: 'test-results/woche-ruhiger-iphone.png' });
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('Doppelt auf „Speichern“ getippt, während das Speichern dauert: nur ein Termin', async ({ page }) => {
    await page.setViewportSize(IPAD);
    let posts = 0;
    await page.route('**/api/events', async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      posts++;
      await new Promise((ok) => setTimeout(ok, 800)); // langsamer Kompass-Rechner
      return r.fallback();
    });
    await page.goto('/#/calendar');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
    const dlg = page.getByRole('dialog', { name: 'Neuer Termin' });
    await dlg.getByLabel('Titel').fill('Doppelt getippt');
    // zwei Tipps im selben Augenblick – vor dem nächsten Zeichnen, da hilft „disabled“ noch nicht
    await dlg.getByRole('button', { name: 'Speichern' }).evaluate((b: HTMLButtonElement) => {
      b.click();
      b.click();
    });
    await expect(dlg).toHaveCount(0);
    expect(posts).toBe(1);
    const day = 86400_000,
      q = `from=${new Date(Date.now() - 2 * day).toISOString()}&to=${new Date(Date.now() + 2 * day).toISOString()}`;
    const all = (await adminApi(`/events?${q}`, undefined, 'GET')) as { title: string }[];
    expect(all.filter((e) => e.title === 'Doppelt getippt')).toHaveLength(1);
  });

  test('Anderes Gerät hat den Termin inzwischen geändert: Hinweis statt still überschreiben, zweites „Speichern“ ersetzt', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const id = await addEventToday(page, 'Elternabend', 20, 15, 60);
    await page.locator('.blk', { hasText: 'Elternabend' }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Titel').fill('Elternabend Klasse 3');
    await adminApi(`/events/${id}`, { title: 'Elternabend (verschoben)' }, 'PATCH'); // am Handy geändert, während das Formular offen ist
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await expect(dlg.getByRole('alert')).toHaveText(/anderen Gerät geändert.*Nochmal „Speichern“ ersetzt/);
    await expect(dlg.getByLabel('Titel')).toHaveValue('Elternabend Klasse 3'); // eigene Eingabe bleibt stehen
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await expect(dlg).toHaveCount(0);
    await expect(page.locator('.blk', { hasText: 'Elternabend Klasse 3' }).first()).toBeVisible();
  });

  test('Zweimal kurz hintereinander ziehen: kein Schein-Konflikt mit der eigenen ersten Verschiebung', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Zweimal-Zug', 8, 0, 60);
    await page.reload();
    await chooseView(page, 'Woche');
    const blk = page.locator('.blk', { hasText: 'Zweimal-Zug' });
    await gridToTop(page);
    // Neuladen der Termine nach dem ersten Zug kommt erst spät an (langsames Netz)
    await page.route('**/api/events?*', async (r) => {
      await new Promise((ok) => setTimeout(ok, 4000));
      await r.continue().catch(() => {});
    });
    const drag = async () => {
      const box = (await blk.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + 10);
      await page.mouse.down();
      await page.waitForTimeout(600);
      await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 });
      await page.mouse.up();
    };
    await drag();
    await expect(page.locator('.toast')).toContainText('09:00–10:00');
    await drag();
    await expect(page.locator('.toast')).toContainText('10:00–11:00');
    await expect(page.locator('.toast')).not.toContainText('anderen Gerät');
  });

  test('iPad: Kalender nutzt die Breite, Knöpfe mit Haarlinie, Ganztägiges so groß wie Termine', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1024 }); // 13"-Wand-iPad
    // erst weiter, wenn der Live-Abgleich verbunden ist – sonst verpasst die Seite die Termine unten
    const live = page.waitForResponse((r) => r.url().endsWith('/api/stream'));
    await page.goto('/#/calendar');
    await live;
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const next = new Date(day);
    next.setDate(day.getDate() + 1);
    await page.evaluate(
      async ([start, end]) => {
        await fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Ganztags-Test', start, end, allDay: true, memberIds: [] }),
        });
      },
      [ymd(day), ymd(next)],
    );
    await addEventToday(page, 'Raster-Test', 9, 0, 120);
    const bar = page.locator('.adbar', { hasText: 'Ganztags-Test' });
    const blk = page.locator('.blk', { hasText: 'Raster-Test' }).locator('.bt');
    await expect(bar).toBeVisible();
    await expect(blk).toBeVisible();
    const size = (l: typeof bar) => l.evaluate((el) => getComputedStyle(el).fontSize);
    expect(await size(bar)).toBe(await size(blk));
    // Zeitraster reicht bis höchstens 16 px an den rechten Rand
    const grid = (await page.locator('.tg').boundingBox())!;
    expect(1366 - (grid.x + grid.width)).toBeLessThanOrEqual(16);
    // Heute, Pfeile und Ansicht-Umschalter haben eine sichtbare Haarlinie
    for (const l of [
      page.getByRole('button', { name: 'Heute' }),
      page.getByRole('button', { name: 'Zurück' }),
      page.getByRole('tablist', { name: 'Ansicht' }),
    ]) {
      expect(await l.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px');
    }
  });

  test('Woche Mo–So ist die Startansicht', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.dayhead')).toHaveCount(7);
    await expect(page.locator('.dayhead').first()).toContainText('Mo');
    await expectTidyHeader(page);
  });

  for (const [name, size] of [
    ['iPad quer', IPAD],
    ['iPad hochkant', IPAD_PORTRAIT],
    ['iPhone', IPHONE],
  ] as const) {
    test(`Monat (${name}): Einträge bleiben in der Kachel, Rest als „+N“`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await chooseView(page, 'Monat');
      const today = page.locator('.mcell.today');
      await expect(today.locator('.mmore')).toBeVisible();
      const cell = (await today.boundingBox())!;
      for (const chip of await today.locator('.mchip').all()) {
        const b = (await chip.boundingBox())!;
        expect(b.y + b.height).toBeLessThanOrEqual(cell.y + cell.height + 1);
      }
      await expectTidyHeader(page);
    });
  }

  test('Monat (iPhone): Farbbalken statt winziger Titel, Tippen öffnet den Tag; iPad zeigt weiter Titel', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const today = page.locator('.mcell.today');
    await expect(today.locator('.mline').first()).toBeVisible();
    await expect(today.locator('button.mchip')).toHaveCount(0);
    expect((await today.locator('.mline').first().boundingBox())!.height).toBeLessThanOrEqual(8);
    await expect(today.locator('.sr-only')).toContainText('Termin 7 mit langem Titel'); // VoiceOver liest die Termine vor
    await today.locator('.mline').first().click();
    await expect(page.locator('.mcell')).toHaveCount(0); // Tagesansicht
    await page.setViewportSize(IPAD);
    // Erst warten, bis die App auf iPad umgestellt hat (Umschalter statt Menü) – sonst greift chooseView noch den iPhone-Weg
    await expect(page.getByRole('tablist', { name: 'Ansicht' })).toBeVisible();
    await chooseView(page, 'Monat');
    await expect(page.locator('.mcell.today button.mchip').first()).toBeVisible();
    await expect(page.locator('.mline')).toHaveCount(0);
  });

  test('Monat: VoiceOver erreicht Tag und Termine einzeln (Kachel ist kein Knopf mit Knöpfen darin)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const today = page.locator('.mcell.today');
    await expect(today).not.toHaveAttribute('role', 'button');
    await expect(today.locator('button.mchip').first()).toBeVisible();
    await today.getByRole('button', { name: /, Tag öffnen$/ }).click();
    await expect(page.locator('.mcell')).toHaveCount(0); // Tagesansicht
  });

  test('gemeinsame Termine zeigen alle Beteiligten (Woche und 2 Wochen)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const blk = page.locator('.adbar', { hasText: 'Gemeinsam' });
    await expect(blk.locator('.badges .avatar')).toHaveCount(2);
    await expect(blk.locator('.badges')).toHaveAttribute('aria-label', 'Nutzer 1, Nutzer 2');
    // Termine einer Person: nur Farbe, keine Gesichter (ruhiger)
    await expect(page.locator('.blk', { hasText: 'Termin 7' }).locator('.badges')).toHaveCount(0);
    await chooseView(page, '2 Wochen'); // grosse Kacheln: der volle Testtag zeigt dort mehrere Eintraege
    const today = page.locator('.mcell.today');
    await expect(today.locator('.mchip', { hasText: 'Gemeinsam' }).locator('.avatar')).toHaveCount(2);
    // Termine mit nur einer Person: Farbe genügt, keine Gesichter
    await expect(today.locator('.mchip', { hasText: 'Termin 7' }).locator('.avatar')).toHaveCount(0);
  });

  test('Kopfzeile zeigt nur den aktuellen Zeitraum; Pfeile blättern', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const pill = page.locator('.pills .pill');
    await expect(pill).toHaveCount(1);
    const now = await pill.innerText();
    expect(now).toMatch(/^\d{1,2}\. \S+ – \d{1,2}\. \S+ · KW \d+$/);
    await page.getByLabel('Weiter').click();
    await expect(pill).toHaveCount(1);
    await expect(pill).not.toHaveText(now);
    await page.getByLabel('Zurück').click();
    await expect(pill).toHaveText(now);
  });

  test(
    'Kopfzeile iPad: oben Personen, Wetter, Suche, Einstellungen – darunter Heute, Umschalter und ‹ Zeitraum ›',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPAD);
      await page.goto('/#/calendar');
      const tabs = page.getByRole('tablist', { name: 'Ansicht' });
      await expect(tabs.getByRole('tab', { name: 'Woche', exact: true })).toHaveAttribute('aria-selected', 'true');
      // eine Zeile unter Suche/Einstellungen, alle Knöpfe mindestens 48 px hoch
      const [search, today, back, next] = await Promise.all(
        ['Suche', 'Heute', 'Zurück', 'Weiter'].map((n) => page.getByLabel(n, { exact: true }).boundingBox()),
      );
      expect(today!.y).toBeGreaterThan(search!.y + search!.height - 1);
      for (const b of [search, today, back, next]) expect(b!.height).toBeGreaterThanOrEqual(48);
      // Pfeile umrahmen den Zeitraum
      const pill = await page.locator('.pills .pill.on').boundingBox();
      expect(back!.x + back!.width).toBeLessThanOrEqual(pill!.x);
      expect(next!.x).toBeGreaterThanOrEqual(pill!.x + pill!.width);
      await tabs.getByRole('tab', { name: 'Monat' }).click();
      await expect(tabs.getByRole('tab', { name: 'Monat' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('.pills .pill.on')).not.toContainText('KW');
    },
  );

  test('Tag am iPad: nur „Jetzt & gleich“ – große Karte für Laufendes, farbige Karten für später; anderer Tag: Termine als Karten', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Läuft-Test', 11, 30, 90, ['m-2']);
    await addEventToday(page, 'Gleich-Test', 12, 20, 30);
    await chooseView(page, 'Tag');
    await expect(page.locator('.tg')).toHaveCount(0); // kein Zeitraster
    const jetzt = page.getByRole('region', { name: 'Jetzt' });
    const gleich = page.getByRole('region', { name: 'Gleich' });
    await expect(jetzt.locator('.dn-now, .dn-card').filter({ hasText: 'Läuft-Test' }).first()).toContainText('noch');
    await expect(gleich.locator('.dn-card', { hasText: 'Gleich-Test' })).toContainText('in 20 Min.');
    // Uhrzeit lesbar: „12:30 – 13:30 Uhr“ (nicht „12:3013:30“)
    await expect(gleich.locator('.dn-card', { hasText: 'Gleich-Test' })).toContainText(/\d\d:\d\d – \d\d:\d\d Uhr/);
    await expect(jetzt.locator('.dn-now, .dn-card').filter({ hasText: 'Läuft-Test' }).first()).toContainText(/\d\d:\d\d – \d\d:\d\d Uhr/);
    // Karte in der Farbe des Termins (Person m-2), nicht grau
    const bg = await gleich.locator('.dn-card', { hasText: 'Gleich-Test' }).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe('rgba(0, 0, 0, 0)');
    // Jetzt links, Gleich rechts
    const [l, r] = [await jetzt.boundingBox(), await gleich.boundingBox()];
    expect(l!.x + l!.width).toBeLessThanOrEqual(r!.x);
    await gleich.locator('.dn-card', { hasText: 'Gleich-Test' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    // anderer Tag: keine „Jetzt“-Spalte, die Termine des Tages als Karten
    await page.getByLabel('Weiter').click();
    await expect(jetzt).toHaveCount(0);
    await expect(page.locator('.dn-other')).toBeVisible();
  });

  test('Drei gleichzeitige Termine: eine Sammelkarte statt schmaler Streifen; antippen ⇒ Liste ⇒ Termin', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    for (const [t, m] of [
      ['Sammel-A', 0],
      ['Sammel-B', 5],
      ['Sammel-C', 10],
    ] as const)
      await addEventToday(page, t, 19, m, 40);
    await page.reload();
    const crowd = page.getByRole('button', { name: '3 Termine gleichzeitig' });
    await expect(crowd).toBeVisible();
    await expect(page.locator('.blk:not(.crowd)', { hasText: 'Sammel-A' })).toHaveCount(0);
    expect((await crowd.boundingBox())!.width).toBeGreaterThan(100); // volle Spaltenbreite statt Streifen
    // daneben tippen schließt nur die Liste (kein „Neuer Termin“)
    await crowd.click();
    await page.mouse.click(5, 5);
    await expect(page.locator('.popover')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await crowd.click();
    const items = page.locator('.popover .crowd-item');
    await expect(items).toHaveText([/Sammel-A/, /Sammel-B/, /Sammel-C/]);
    await items.nth(1).click();
    await expect(page.getByRole('dialog').getByLabel('Titel')).toHaveValue('Sammel-B');
  });

  test('Woche: heutiger Tag als „So. (6) Heute“ – Ziffer weiß auf roter Pille, eine Zeile', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const today = page.locator('.dayhead.today');
    await expect(today).toHaveCount(1);
    await expect(today.locator('.dh-today')).toHaveText('Heute');
    const num = today.locator('.num');
    expect(await num.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(255, 255, 255)');
    expect(await num.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    const [wd, n, word] = await Promise.all(['.dh-wd', '.num', '.dh-today'].map((c) => today.locator(c).boundingBox()));
    for (const b of [n, word]) expect(Math.abs(b!.y + b!.height / 2 - (wd!.y + wd!.height / 2))).toBeLessThan(4); // eine Reihe
    await expect(today.locator('.dh-wd')).not.toContainText(','); // „Di. 8“, nicht „Di., 8“
  });

  test('Neu → Termin beginnt zur nächsten vollen Stunde, nicht minutengenau', async ({ page }) => {
    await page.clock.setSystemTime(new Date(new Date().setHours(12, 52, 0, 0))); // „krumme“ Uhrzeit
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
    await expect(page.getByLabel('Beginn Uhrzeit')).toHaveValue(/^\d\d:00$/); // volle Stunde (Testrechner und Browser können andere Zeitzonen haben)
  });

  test('Heute-Knopf nach dem Blättern in Messing wie der Neu-Knopf, nicht Rot (Rot = Löschen / Markierung des Tages)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const btn = page.getByRole('button', { name: 'Heute' });
    await page.getByRole('button', { name: 'Weiter' }).click();
    await expect(btn).toHaveClass(/\bhl\b/);
    const [bg, brass, accent] = await btn.evaluate((el) => {
      const probe = (v: string) => {
        const d = document.createElement('i');
        d.style.color = `var(${v})`;
        el.append(d);
        const c = getComputedStyle(d).color;
        d.remove();
        return c;
      };
      return [getComputedStyle(el).backgroundColor, probe('--brass'), probe('--accent')];
    });
    expect(bg).toBe(brass);
    expect(bg).not.toBe(accent);
    await btn.click();
    await expect(btn).not.toHaveClass(/\bhl\b/);
  });

  test('Termin aus einem Abo mit Link: Knopf „Zu-/Absage in SpielerPlus“ öffnet das Original in neuem Tab', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const start = new Date();
    start.setHours(20, 15, 0, 0); // nicht in der Sammelkarte des Tests davor (19 Uhr)
    await page.route(/\/api\/events\?/, async (r) => {
      const res = await r.fetch();
      const list = (await res.json()) as unknown[];
      await r.fulfill({
        response: res,
        json: [
          ...list,
          {
            id: 'c-sp:training.1:1',
            title: 'Training',
            start: start.toISOString(),
            end: new Date(+start + 75 * 60_000).toISOString(),
            allDay: false,
            memberIds: [],
            origin: 'feed',
            calendarId: 'c-sp',
            calendarName: 'Verein',
            link: 'https://www.spielerplus.de/training/view?id=1',
          },
        ],
      });
    });
    await page.goto('/#/calendar');
    await page.locator('.blk', { hasText: 'Training' }).first().click();
    const btn = page.getByRole('dialog').getByRole('link', { name: 'Zu-/Absage in SpielerPlus' });
    await expect(btn).toHaveAttribute('href', 'https://www.spielerplus.de/training/view?id=1');
    await expect(btn).toHaveAttribute('target', '_blank');
    await expect(btn).toHaveAttribute('rel', /noopener/);
  });

  test('Serie: Schalter „In den Schulferien pausieren“ erst bei Wiederholung', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.getByLabel('Neu', { exact: true }).click();
    await page.locator('.menu-item').first().click();
    await page.getByRole('button', { name: /Wiederholen, (Erinnerung, )?Ort, Notiz/ }).click();
    const pause = page.getByRole('switch', { name: 'In den Schulferien pausieren' });
    await expect(pause).toHaveCount(0);
    await page.locator('select').first().selectOption('weekly');
    await expect(pause).toBeVisible();
    const box = (await pause.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });

  test('„Vorfreude“: Schalter unter „Mehr“, steht danach in der Kurzfassung', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.getByLabel('Neu', { exact: true }).click();
    await page.locator('.menu-item').first().click();
    await page.getByRole('button', { name: /Wiederholen, (Erinnerung, )?Ort, Notiz/ }).click();
    const joy = page.getByRole('switch', { name: 'Vorfreude' });
    await expect(joy).not.toBeChecked();
    await joy.click();
    await expect(joy).toBeChecked();
    await expect(page.locator('.more-toggle')).toContainText('Vorfreude'); // Kurzfassung nennt es
  });

  test('Woche: Raster wächst mit den Terminen – Termin um 5 Uhr erweitert die immer sichtbaren 8–18 Uhr', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const id = await addEventToday(page, 'Frühdienst', 5, 0, 30);
    await page.reload();
    await chooseView(page, 'Woche');
    // vorher fest ab 6 Uhr (erste Beschriftung 7) – jetzt beginnt das Raster spätestens um 5 Uhr
    await expect.poll(async () => Number(await page.locator('.tg-body .hours span').first().textContent())).toBeLessThanOrEqual(6);
    await page.locator('.tg-body').evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(page.locator('.blk', { hasText: 'Frühdienst' })).toBeInViewport();
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('Woche: Titel bricht nach der Uhrzeit um statt abgeschnitten zu werden (Safari 16 braucht ein echtes Leerzeichen)', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const id = await addEventToday(page, 'Adventsmarktbesuch', 16, 0, 120);
    await page.reload();
    await chooseView(page, 'Woche');
    const tx = page.locator('.blk', { hasText: 'Adventsmarktbesuch' }).locator('.tx');
    await expect(tx).toBeVisible();
    // ohne Leerzeichen ist „16:00Adventsmarktbesuch“ ein Wort: altes Safari bricht es nicht um, sondern schneidet ab
    expect(await tx.evaluate((el) => /^\s+$/.test(el.querySelector('.bm')!.nextSibling?.textContent ?? ''))).toBe(true);
    expect(await tx.evaluate((el) => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth + 1)).toBe(true); // ragt nicht aus dem Kasten
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('Woche öffnet ohne abgeschnittenen Termin; Monat ohne „Ganztag“-Etikett; iPhone: runder Knopf nicht über den Aufgaben', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const id = await addEventToday(page, 'Langer Vormittag', 8, 30, 330); // läuft um 10 Uhr (2 h vor „jetzt“ = 12 Uhr)
    await page.reload();
    await chooseView(page, 'Woche');
    const blk = page.locator('.blk', { hasText: 'Langer Vormittag' });
    await expect(blk).toBeVisible();
    // Termin beginnt sichtbar, nicht oben abgeschnitten (Termine laden nach dem Öffnen – Raster zieht nach)
    await expect
      .poll(async () => (await blk.boundingBox())!.y - (await page.locator('.tg-body').boundingBox())!.y)
      .toBeGreaterThanOrEqual(-1);
    await chooseView(page, 'Monat');
    await expect(page.locator('.mchip').first()).toBeVisible();
    await expect(page.locator('.mchip .mt', { hasText: 'Ganztag' })).toHaveCount(0);
    await page.setViewportSize(IPHONE);
    await expect(page.getByLabel('Neu', { exact: true })).toBeVisible();
    await page.goto('/#/chores');
    await expect(page.locator('.card').first()).toBeVisible();
    await expect(page.getByLabel('Neu', { exact: true })).toBeHidden();
    await adminApi(`/events/${id}`, undefined, 'DELETE'); // sonst drei gleichzeitige Termine in späteren Tests
  });

  test('Tag am iPad: Ganztägiges als Leiste oben (Chips), nicht unter „Jetzt“/„Gleich“; mehrtägig mit Uhrzeit ebenso', async ({ page }) => {
    const d = new Date();
    const reise = (await adminApi('/events', {
      title: 'Reise-Test',
      start: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 8).toISOString(),
      end: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 18).toISOString(),
      allDay: false,
      memberIds: ['m-1'],
    })) as { id: string };
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Tag');
    const strip = page.getByRole('region', { name: 'Ganztägig' });
    await expect.poll(() => page.evaluate(() => document.querySelector('.cal-wrap')!.className)).toBe('cal-wrap'); // Zoom-Übergang vorbei (sonst kleiner gemessen)
    // aus setup.ts: „Ferienlager“ (ab heute 3 Tage) und „Gemeinsam“ (heute, zwei Personen)
    for (const t of ['Ferienlager', 'Gemeinsam', 'Reise-Test']) await expect(strip.locator('.ad-chip', { hasText: t })).toBeVisible();
    await expect(strip.locator('.ad-chip', { hasText: 'Gemeinsam' }).locator('.avatar')).toHaveCount(2);
    for (const name of ['Jetzt', 'Gleich'])
      await expect(page.getByRole('region', { name })).not.toContainText(/Ferienlager|Gemeinsam|Reise-Test/);
    // über beiden Spalten, Chips nie breiter als der Bildschirm
    const [s, j] = [await strip.boundingBox(), await page.getByRole('region', { name: 'Jetzt' }).boundingBox()];
    expect(s!.y + s!.height).toBeLessThanOrEqual(j!.y);
    for (const b of await strip.locator('.ad-chip').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(IPAD.width);
    await strip.locator('.ad-chip', { hasText: 'Ferienlager' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    // morgen: Ferienlager und Reise noch da, „Gemeinsam“ (nur heute) nicht; keine Karte „ganztägig“ mehr
    await page.getByLabel('Weiter').click();
    await expect(strip.locator('.ad-chip', { hasText: 'Ferienlager' })).toBeVisible();
    await expect(strip.locator('.ad-chip', { hasText: 'Reise-Test' })).toBeVisible();
    await expect(strip).not.toContainText('Gemeinsam');
    await expect(page.locator('.dn-card', { hasText: 'Ferienlager' })).toHaveCount(0);
    await adminApi(`/events/${reise.id}`, undefined, 'DELETE');
  });

  test('Tagesansicht: Pfeile blättern tageweise', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Tag');
    await expect(page.getByRole('region', { name: 'Jetzt' })).toBeVisible();
    const pill = page.locator('.pills .pill');
    const today = await pill.innerText();
    expect(today).toMatch(/(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag), \d+\. /);
    await page.getByLabel('Weiter').click();
    await expect(pill).not.toHaveText(today);
    await page.getByLabel('Zurück').click();
    await expect(pill).toHaveText(today);
    await expectTidyHeader(page);
  });

  test('Woche: Termin über einem laufenden bleibt ganz sichtbar (laufender ist angehoben, liegt aber nicht darüber)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    // läuft seit einer Stunde, noch drei; „Termin 13“ (setup.ts) beginnt darin und liegt eingerückt darüber
    const id = await addEventToday(page, 'Langer Workshop', 11, 0, 4 * 60, ['m-1']);
    const run = page.locator('.blk.running', { hasText: 'Langer Workshop' });
    const over = page.locator('.blk.over', { hasText: 'Termin 13 ' });
    await expect(run).toBeVisible();
    await over.scrollIntoViewIfNeeded();
    const b = (await over.boundingBox())!;
    const r = (await run.boundingBox())!;
    expect(b.x).toBeLessThan(r.x + r.width); // liegt wirklich über dem laufenden
    // links im eingerückten Termin (dort, wo auch der laufende ist) trifft ein Tipp den eingerückten, nicht den laufenden
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.closest('.blk')?.textContent ?? '',
      [b.x + 12, b.y + b.height / 2],
    );
    expect(hit).toContain('Termin 13');
    await page.screenshot({ path: 'test-results/laufend-unter-eingerueckt-ipad.png' });
    // Dunkel: laufender Termin etwas gedämpft statt voll in der hellen Personenfarbe
    const bg = () => run.evaluate((el) => getComputedStyle(el).backgroundColor);
    const light = await bg();
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark';
    });
    expect(await bg()).not.toBe(light);
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
    });
    // Tag: Überschneidung als ein Ring außen um die ganze Karte (samt Farbleiste), nicht innen daneben
    await chooseView(page, 'Tag');
    const card = page.locator('.dn-card.clash').first();
    await expect(card).toBeVisible();
    expect(await card.evaluate((el) => getComputedStyle(el).boxShadow)).not.toContain('inset');
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('Monat: Balken verdeckt in voller Kachel keinen Eintrag (Tageszahl schrumpft nicht)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const cell = page.locator('.mcell.today');
    await expect(cell.locator('.mmore')).toBeVisible(); // volle Kachel (setup.ts: zwölf Termine heute)
    const bar = page.locator('.mbar', { hasText: 'Ferienlager' }).first();
    const barB = (await bar.boundingBox())!;
    const chipB = (await cell.locator('.mchip').first().boundingBox())!;
    expect(chipB.y).toBeGreaterThanOrEqual(barB.y + barB.height - 1);
    const day = (await cell.locator('.mday').boundingBox())!;
    expect(day.height).toBeGreaterThanOrEqual(27); // 28 px wie in --dlab gerechnet
  });

  test('Monat: mehrtägige Termine als durchgehender Balken, nicht pro Tag', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const bars = page.locator('.mbar', { hasText: 'Ferienlager' });
    expect(await bars.count()).toBeGreaterThanOrEqual(1);
    expect(await bars.count()).toBeLessThanOrEqual(2); // bei Wochenwechsel zwei Teile
    await expect(page.locator('.mchip', { hasText: 'Ferienlager' })).toHaveCount(0);
    await bars.first().click();
    await expect(page.getByRole('dialog').locator('input').first()).toHaveValue('Ferienlager');
  });

  test('Mehrtägig mit Uhrzeit (z. B. Mi 8:00 – Fr 18:00): Balken wie ganztägig – 2 Wochen über den Kacheln, Woche oben', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const id = await addEventToday(page, 'Dienstreise', 8, 0, 58 * 60);
    await page.reload();
    await chooseView(page, '2 Wochen');
    await expect(page.locator('.mbar', { hasText: 'Dienstreise' }).first()).toBeVisible();
    await expect(page.locator('.mchip', { hasText: 'Dienstreise' })).toHaveCount(0);
    await chooseView(page, 'Woche');
    await expect(page.locator('.adbar', { hasText: 'Dienstreise' })).toHaveCount(1);
    await expect(page.locator('.blk', { hasText: 'Dienstreise' })).toHaveCount(0);
    // iPhone-Liste: am ersten Tag „08:00 Beginn“ statt „08:00 18:00“
    await page.setViewportSize(IPHONE);
    await expect(page.locator('.ag-item', { hasText: 'Dienstreise' }).first().locator('.ag-time')).toHaveText('08:00Beginn');
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('Woche: viele Ganztags-Termine ⇒ nichts abgeschnitten, „+N weitere“ je Tag, Pfeil klappt auf und zu', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const ids = await page.evaluate(async () => {
      const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const mon = new Date();
      mon.setHours(12, 0, 0, 0);
      mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
      const at = (i: number) => key(new Date(+mon + i * 86400_000));
      const out: string[] = [];
      for (const [t, a, b] of [
        ['Voll A', 0, 7],
        ['Voll B', 0, 7],
        ['Voll C', 0, 7],
        ['Voll D', 2, 5],
      ] as const) {
        const r = await fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: t, start: at(a), end: at(b), allDay: true, memberIds: [] }),
        });
        out.push(((await r.json()) as { id: string }).id);
      }
      return out;
    });
    await page.reload();
    await chooseView(page, 'Woche');
    const more = page.locator('.admore');
    await expect(more.first()).toBeVisible();
    // jeder sichtbare Balken liegt ganz in der Ganztags-Zeile (keiner halb abgeschnitten)
    const row = (await page.locator('.allday').boundingBox())!;
    for (const b of await page.locator('.adbar').all()) {
      const box = (await b.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(row.y + row.height + 1);
    }
    await more.first().click();
    await expect(page.locator('.admore')).toHaveCount(0);
    await expect(page.locator('.adbar', { hasText: 'Voll D' })).toBeVisible();
    await page.getByLabel('Ganztägige Termine zuklappen').click();
    await expect(page.locator('.admore').first()).toBeVisible();
    for (const id of ids) await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('Kalender: später beginnender Termin liegt in voller Breite über dem laufenden statt ihn zu halbieren', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    // nächste Woche, gleicher Wochentag: dort liegt nichts von anderen Tests
    const ids = await page.evaluate(async () => {
      const mk = async (title: string, h: number, m: number, min: number) => {
        const s = new Date();
        s.setDate(s.getDate() + 7);
        s.setHours(h, m, 0, 0);
        const r = await fetch('/api/events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            start: s.toISOString(),
            end: new Date(+s + min * 60_000).toISOString(),
            allDay: false,
            memberIds: [],
          }),
        });
        return (await r.json()).id as string;
      };
      return [await mk('Langes Essen', 15, 0, 8 * 60), await mk('Fussballtraining Nutzer 3', 16, 45, 90)];
    });
    await page.reload();
    await page.getByRole('button', { name: 'Weiter' }).click();
    const long = page.locator('.blk', { hasText: 'Langes Essen' });
    const train = page.locator('.blk', { hasText: 'Fussballtraining' });
    await train.scrollIntoViewIfNeeded();
    const [longB, trainB] = [(await long.boundingBox())!, (await train.boundingBox())!];
    const colB = await train.evaluate((el) => {
      const r = el.parentElement!.getBoundingClientRect();
      return { x: r.x, width: r.width };
    });
    expect(trainB.width).toBeGreaterThan(colB.width - 8); // volle Spaltenbreite (vorher: halbe)
    expect(trainB.x).toBeLessThan(colB.x + 4);
    expect(trainB.y).toBeGreaterThan(longB.y + 30); // Titel des langen Termins bleibt oben sichtbar
    await expect(train).toHaveClass(/\bover\b/);
    await expect(train).toContainText('16:45');
    await page.screenshot({ path: 'test-results/ueberlappung-woche-ipad.png' });
    await page.evaluate((list) => Promise.all(list.map((id) => fetch(`/api/events/${id}`, { method: 'DELETE' }))), ids);
  });

  test('Karte im Termin: standardmäßig aus (Datenschutz); eingeschaltet kleine Karte ohne die App zu verlassen', async ({ page }) => {
    // kein Netz zu OpenStreetMap im Test: Ort und Kartenbild simuliert
    const asked: string[] = [];
    const set = (v: boolean) =>
      page.evaluate(
        (on) =>
          fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ calendar: { map: on } }),
          }),
        v,
      );
    // Ausgangslage: aus ⇒ keine Karte und KEINE Anfrage nach draußen
    await page.route('**/api/geo?*', (r) => {
      asked.push(new URL(r.request().url()).searchParams.get('q')!);
      return r.fulfill({ json: { lat: 52.5163, lon: 13.3777 } });
    });
    // Beispieldaten nur für diesen Test an (Termin mit Ort, nur lesbar ⇒ Ansicht mit Karte); sonst in den Tests aus
    const demo = ((await adminApi('/calendars', undefined, 'GET')) as { id: string; provider: string }[]).find(
      (c) => c.provider === 'demo',
    )!;
    await adminApi(`/calendars/${demo.id}`, { enabled: true }, 'PATCH');
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.locator('.blk', { hasText: 'Zahnarzt' }).first().click();
    await expect(page.locator('.modal')).toContainText('Praxis Dr. Meyer');
    await expect(page.locator('.evmap')).toHaveCount(0);
    expect(asked).toEqual([]);
    await page.getByRole('button', { name: 'Schließen' }).click();
    await set(true);
    await page.route('**/api/geo/tile/**', (r) =>
      r.fulfill({ path: join(import.meta.dirname, 'fixtures', 'tile.png'), contentType: 'image/png' }),
    );
    for (const [size, name] of [
      [IPAD, 'ipad'],
      [IPHONE, 'iphone'],
    ] as const) {
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await page.locator('.blk, .ag-item', { hasText: 'Zahnarzt' }).first().click();
      const map = page.getByRole('img', { name: /^Karte: Praxis Dr\. Meyer/ });
      await expect(map).toBeVisible();
      await expect(map.locator('img').first()).toHaveJSProperty('complete', true);
      await expect(map.getByText('© OpenStreetMap-Mitwirkende')).toBeVisible(); // Namensnennung Pflicht
      await expect(map.locator('a')).toHaveCount(0); // kein Link aus der App heraus
      const [box, dlg] = [(await map.boundingBox())!, (await page.locator('.modal').boundingBox())!];
      expect(box.x + box.width).toBeLessThanOrEqual(dlg.x + dlg.width); // nichts ragt heraus
      await page.screenshot({ path: `test-results/karte-${name}.png` });
      await page.getByRole('button', { name: 'Schließen' }).click();
    }
    expect(asked[0]).toBe('Praxis Dr. Meyer');
    await set(false);
    await adminApi(`/calendars/${demo.id}`, { enabled: false }, 'PATCH');
  });

  test('Monat zeigt Kalenderwochen (abschaltbar unter Kalender)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const kw = page.locator('.mkw');
    const rows = (await page.locator('.mcell').count()) / 7;
    await expect(kw).toHaveCount(rows);
    await expect(kw.first()).toHaveText(/^KW \d{1,2}$/);
    // Ausschalten -> verschwinden; wieder einschalten (andere Tests erwarten den Standard)
    const toggle = async () => {
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Kalender' }).click();
      await page.getByRole('switch', { name: 'KW' }).click();
      await page.goto('/#/calendar');
    };
    await toggle();
    await expect(page.locator('.mkw')).toHaveCount(0);
    await toggle();
    await expect(page.locator('.mkw')).toHaveCount(rows);
  });

  test('Woche: einstündiger Termin zeigt wie alle „von – bis“ über dem Titel, nichts abgeschnitten; halbe Stunden gepunktet', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    // nächste Woche: dort liegen keine anderen Testtermine daneben (volle Spaltenbreite)
    const id = await page.evaluate(async () => {
      const s = new Date();
      s.setDate(s.getDate() + 7);
      s.setHours(16, 45, 0, 0);
      const r = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Fussballtraining (Kind)',
          start: s.toISOString(),
          end: new Date(+s + 60 * 60_000).toISOString(),
          allDay: false,
          memberIds: [],
        }),
      });
      return (await r.json()).id as string;
    });
    await page.reload();
    await chooseView(page, 'Woche');
    await page.getByRole('button', { name: 'Weiter' }).click();
    const blk = page.locator('.blk', { hasText: 'Fussballtraining' });
    await blk.scrollIntoViewIfNeeded();
    await expect(blk).toHaveClass(/\btall\b/);
    await expect(blk.locator('.bm')).toHaveText('16:45 – 17:45');
    // Uhrzeit und Titel passen ganz hinein (Text endet innerhalb des Kastens)
    const [txt, box] = await blk.evaluate((el) => [
      el.querySelector('.tx')!.getBoundingClientRect().bottom,
      el.getBoundingClientRect().bottom,
    ]);
    expect(txt).toBeLessThanOrEqual(box! - 1); // 1 px Rand
    const dots = await page
      .locator('.tcol')
      .first()
      .evaluate((el) => getComputedStyle(el, '::before').maskImage);
    expect(dots).toContain('repeating-linear-gradient');
    await page.screenshot({ path: 'test-results/einstuendig-woche-ipad.png' });
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  });

  test('Woche: kurze Termine einzeilig („13:00 Titel“), keine abgeschnittenen Uhrzeiten', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const short = page.locator('.blk.short').first();
    await expect(short).toBeVisible();
    await expect(short.locator('.bm')).toHaveText(/^\d\d:\d\d$/);
    const h = await short.evaluate((el) => [el.scrollHeight, el.clientHeight]);
    expect(h[0]).toBeLessThanOrEqual(h[1]! + 1);
  });

  test('Rückgängig: gelöschter Termin verschwindet sofort und kommt zurück', async ({ page }) => {
    await page.clock.install({ time: noon() }); // Frist für „Rückgängig“ vorspulen statt 6,5 s zu warten
    await trackFetches(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.evaluate(() => {
      const s = new Date();
      s.setHours(8, 0, 0, 0);
      return fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Undo-Termin',
          start: s.toISOString(),
          end: new Date(+s + 3_600_000).toISOString(),
          allDay: false,
          memberIds: [],
        }),
      });
    });
    await page.reload();
    await chooseView(page, 'Woche'); // Zeitraster (Tag zeigt am iPad „Jetzt & gleich“)
    await page.locator('.blk', { hasText: 'Undo-Termin' }).first().click();
    await page.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.locator('.modal')).toHaveCount(0);
    const blk = page.locator('.blk', { hasText: 'Undo-Termin' });
    await expect(blk).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(blk).toHaveCount(1);
    await page.clock.runFor(UNDO_MS + 500);
    expect(await fetchCount(page, /^DELETE \/api\/events\//), 'Rückgängig: nichts gelöscht').toBe(0);
    await page.reload();
    await chooseView(page, 'Woche'); // Zeitraster (Tag zeigt am iPad „Jetzt & gleich“)
    await expect(blk).toHaveCount(1);
    // ohne Rückgängig, App in den Hintergrund (iPhone: App wechseln): Löschen geht sofort ab, nicht erst nach 6 s
    await blk.click();
    await page.getByRole('button', { name: 'Löschen' }).click();
    const sent = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/events/'), { timeout: 2000 });
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect((await sent).ok()).toBe(true);
    await page.reload();
    await chooseView(page, 'Woche'); // Zeitraster (Tag zeigt am iPad „Jetzt & gleich“)
    await expect(page.locator('.blk', { hasText: 'Undo-Termin' })).toHaveCount(0);
  });

  test('Termin-Formular: oben nur Was/Für wen/Wann, Rest unter „Mehr“ mit Kurzfassung', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.getByLabel('Neu', { exact: true }).click();
    await page.locator('.menu-item').first().click();
    const modal = page.locator('.modal');
    await expect(modal.getByLabel('Titel')).toBeVisible();
    await expect(modal.getByLabel('Ende Datum')).toHaveCount(0); // ein Tag: kein zweites Datum
    await expect(modal.getByLabel('Ort')).toHaveCount(0); // unter „Mehr“
    await modal.getByLabel('Beginn Uhrzeit').fill('16:15');
    await expect(modal.getByLabel('Ende Uhrzeit')).toHaveValue('17:15'); // Dauer bleibt
    const more = modal.getByRole('button', { name: /Mehr/ });
    await more.click();
    await modal.getByLabel('Ort').fill('Halle');
    await more.click();
    await expect(more).toContainText('Halle');
    await page.screenshot({ path: 'test-results/formular-iphone.png' });
  });

  test('Überschneidung: Hinweis im Formular und Markierung in der Woche', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const me = await page.evaluate(() => fetch('/api/members').then((r) => r.json()));
    const id = me[1].id as string;
    await addEventToday(page, 'Yoga', 6, 0, 60, [id]);
    await addEventToday(page, 'Elternabend', 6, 30, 60, [id]);
    await page.reload();
    await chooseView(page, 'Woche'); // Zeitraster (Tag zeigt am iPad „Jetzt & gleich“)
    await expect(page.locator('.blk.clash', { hasText: 'Yoga' })).toHaveCount(1);
    await expect(page.locator('.blk.clash', { hasText: 'Elternabend' })).toHaveCount(1);
    await expect(page.locator('.blk.clash', { hasText: 'Yoga' }).getByRole('img', { name: 'Überschneidung' })).toBeVisible();
    await page.locator('.blk.clash', { hasText: 'Yoga' }).click();
    await expect(page.getByTestId('clash')).toContainText(/Überschneidung: .+ hat da schon „Elternabend“ \(06:30–07:30\)/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    // dieselbe Markierung (Rahmen + ⚠) im Monat und in der iPhone-Liste
    await chooseView(page, 'Monat');
    await expect(page.locator('.mchip.clash', { hasText: 'Yoga' }).getByRole('img', { name: 'Überschneidung' })).toBeVisible();
    await page.setViewportSize(IPHONE);
    await chooseView(page, 'Woche');
    await expect(page.locator('.ag-item.clash', { hasText: 'Elternabend' }).getByRole('img', { name: 'Überschneidung' })).toBeVisible();
  });

  test('Ziehen ohne Netz: Meldung, Termin springt an die alte Stelle zurück', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Offline-Zieh', 8, 0, 60);
    await page.reload();
    await chooseView(page, 'Woche');
    const blk = page.locator('.blk', { hasText: 'Offline-Zieh' });
    await gridToTop(page);
    const box = (await blk.boundingBox())!;
    await page.route('**/api/**', (r) => r.abort('internetdisconnected')); // Speichern und Neuladen scheitern
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.toast')).toContainText('nicht verschoben');
    await expect(blk.locator('.bm')).toHaveText('08:00 – 09:00');
  });

  test('„Aktualisieren“ in der Leiste: scheitert der Abruf, sagt ein Hinweis es', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.route('**/api/calendars/refresh', (r) =>
      r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Server nicht erreichbar"}' }),
    );
    await page.getByRole('button', { name: 'Aktualisieren' }).click();
    await expect(page.locator('.toast')).toContainText('Aktualisieren klappt gerade nicht');
  });

  test('„Aktualisieren“ in der Leiste fragt auch nach einer neuen Kompass-Version', async ({ page }) => {
    // update() des Service Workers mitzählen – nur so lässt sich die Nachfrage beim Kompass-Rechner beobachten
    await page.addInitScript(() => {
      const w = window as unknown as { swChecks: number };
      w.swChecks = 0;
      const orig = ServiceWorkerRegistration.prototype.update;
      ServiceWorkerRegistration.prototype.update = function () {
        w.swChecks++;
        return orig.call(this);
      };
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.evaluate(() => navigator.serviceWorker.ready);
    const before = await page.evaluate(() => (window as unknown as { swChecks: number }).swChecks);
    await page.getByRole('button', { name: 'Aktualisieren' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { swChecks: number }).swChecks)).toBeGreaterThan(before);
  });

  test('Ziehen, während ein anderes Gerät den Termin geändert hat: nicht still überschrieben, Termin springt zurück', async ({ page }) => {
    await page.route('**/api/stream', (r) => r.abort()); // dieses Gerät erfährt von der Änderung am Handy nichts
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const id = await addEventToday(page, 'Konflikt-Zug', 8, 0, 60);
    await page.reload();
    await chooseView(page, 'Woche');
    const blk = page.locator('.blk', { hasText: 'Konflikt-Zug' });
    await gridToTop(page);
    const before = (await adminApi(`/events/${id}`, { notes: 'am Handy ergänzt' }, 'PATCH')) as { start: string };
    const box = (await blk.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.toast')).toContainText(
      'nicht verschoben – Dieser Termin wurde inzwischen auf einem anderen Gerät geändert',
    );
    const saved = (await adminApi(
      `/events?from=${new Date(Date.now() - 86_400_000).toISOString()}&to=${new Date(Date.now() + 86_400_000).toISOString()}`,
      undefined,
      'GET',
    )) as { id: string; start: string; notes?: string }[];
    const ev = saved.find((e) => e.id === id)!;
    expect(ev.start).toBe(before.start); // nicht verschoben
    expect(ev.notes).toBe('am Handy ergänzt'); // Änderung des Handys bleibt
  });

  test('Termin lange halten und ziehen: verschoben, mit Rückgängig', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Zieh-Test', 8, 0, 60);
    await page.reload();
    await chooseView(page, 'Woche'); // Zeitraster (Tag zeigt am iPad „Jetzt & gleich“)
    const blk = page.locator('.blk', { hasText: 'Zieh-Test' });
    await gridToTop(page);
    const box = (await blk.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await expect(blk).toHaveClass(/dragging/);
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 }); // +1 Std. (46 px je Stunde bei „Normal“)
    await page.mouse.up();
    await expect(page.locator('.toast')).toContainText('09:00–10:00');
    await expect(page.locator('.modal')).toHaveCount(0); // kein Formular nach dem Ziehen
    // nur lange halten, nicht bewegen: nichts speichern, keine Meldung
    await page.getByRole('button', { name: 'Rückgängig' }).waitFor({ state: 'detached', timeout: 8000 });
    const b0 = (await blk.boundingBox())!;
    await page.mouse.move(b0.x + b0.width / 2, b0.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page.locator('.toast')).toHaveCount(0);
    await page.reload();
    await chooseView(page, 'Woche');
    await expect(blk.locator('.bm')).toHaveText('09:00 – 10:00'); // eine Stunde: wie alle „von – bis“ über dem Titel
    // Rückgängig nach erneutem Ziehen
    await gridToTop(page);
    const b2 = (await blk.boundingBox())!;
    await page.mouse.move(b2.x + b2.width / 2, b2.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.move(b2.x + b2.width / 2, b2.y + 10 + 29, { steps: 4 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await page.waitForTimeout(500);
    await page.reload();
    await chooseView(page, 'Woche');
    await expect(blk.locator('.bm')).toHaveText('09:00 – 10:00'); // eine Stunde: wie alle „von – bis“ über dem Titel
  });

  test('Wischen blättert (Pfeile bleiben), der Inhalt rutscht dabei nicht zur Seite', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const label = page.locator('.dayhead').first();
    const before = await label.textContent();
    await page.locator('.cal-wrap').evaluate((el) => {
      const t = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(700)], changedTouches: [t(700)], bubbles: true }));
      el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(600)], changedTouches: [t(600)], bubbles: true }));
      (window as unknown as { __mid: string }).__mid = (el as HTMLElement).style.transform; // bleibt stehen
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(520)], bubbles: true }));
    });
    expect(await page.evaluate(() => (window as unknown as { __mid: string }).__mid)).toBe('');
    await expect(label).not.toHaveText(before!);
    await page.getByLabel('Zurück').click();
    await expect(label).toHaveText(before!);
  });

  test('iPhone: Tagesliste lässt sich nicht seitlich verschieben (auch mit „Heute“-Hintergrund)', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Termin mit einem sehr langen Ort', 12, 30, 60);
    await page.reload();
    await chooseView(page, 'Woche');
    const list = page.locator('.agenda');
    await list.locator('.ag-day.today .ag-item').first().waitFor();
    expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await list.evaluate((el) => {
      el.scrollLeft = 40;
    });
    expect(await list.evaluate((el) => el.scrollLeft)).toBe(0);
    // Der hellrote Hintergrund von heute bleibt ganz sichtbar (nicht abgeschnitten) und ragt nicht aus dem Bildschirm
    const box = (await list.locator('.ag-day.today').boundingBox())!;
    const clip = (await list.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(clip.x);
    expect(box.x + box.width).toBeLessThanOrEqual(clip.x + clip.width);
    expect(clip.x + clip.width).toBeLessThanOrEqual(IPHONE.width);
  });

  test('Termin über Mitternacht: „ab“/„bis“ statt „22:00 – 01:00“; Warnzeichen wird im Termin erklärt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Nachtfahrt', 22, 0, 180);
    await page.reload();
    await chooseView(page, 'Woche'); // Zeitraster (Tag zeigt am iPad „Jetzt & gleich“)
    const segs = page.locator('.blk', { hasText: 'Nachtfahrt' }).locator('.bm');
    await expect(segs.first()).toHaveText('ab 22:00');
    if ((await segs.count()) < 2) await page.getByLabel('Weiter').click(); // heute Sonntag ⇒ Rest in der nächsten Woche
    await expect(segs.last()).toHaveText('bis 01:00');
    // Warnzeichen an einem Termin, der nur angesehen werden kann (z. B. aus Google): Detail erklärt es.
    // Eigener Termin am Montag der nächsten Woche überschneidet den Demo-Termin „Zahnarzt“ (Person 2, 10:30–12:15, jede Woche).
    // Nicht diese Woche: Ist heute Montag, fasst die volle Heute-Spalte (Termine anderer Tests) alles zu „3 Termine“ zusammen.
    const demo = ((await adminApi('/calendars', undefined, 'GET')) as { id: string; provider: string }[]).find(
      (c) => c.provider === 'demo',
    )!;
    await adminApi(`/calendars/${demo.id}`, { enabled: true }, 'PATCH');
    const members = (await adminApi('/members', undefined, 'GET')) as { id: string }[];
    await page.evaluate(async (who) => {
      const s = new Date();
      s.setDate(s.getDate() - ((s.getDay() + 6) % 7) + 7);
      s.setHours(11, 0, 0, 0);
      await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Überschneidung-Test',
          start: s.toISOString(),
          end: new Date(+s + 30 * 60_000).toISOString(),
          allDay: false,
          memberIds: [who],
        }),
      });
    }, members[1]!.id);
    await page.reload();
    await chooseView(page, 'Woche');
    await page.getByLabel('Heute').click();
    await page.getByLabel('Weiter').click();
    const ro = page.locator('.blk.clash', { hasText: 'Zahnarzt' }).first();
    await ro.click();
    await expect(page.getByTestId('clash')).toContainText(/Überschneidung: .+ (hat|haben) da schon „/);
  });

  test('Kleine Knöpfe: sichtbar klein, aber mind. 44 px Tippfläche (Termin „+“ im Tageskopf)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const add = page.locator('.dayhead:not(.today) .add').first(); // in der schmalen Heute-Spalte ist „+“ ausgeblendet (montags die erste)
    const b = (await add.boundingBox())!;
    expect(b.width).toBeLessThan(44); // Aussehen unverändert
    // 3 px neben dem sichtbaren Knopf zählt noch als Tippen auf ihn
    const [x, y] = [b.x - 3, b.y + b.height / 2];
    expect(await page.evaluate(({ px, py }) => Boolean(document.elementFromPoint(px, py)?.closest('.add')), { px: x, py: y })).toBe(true);
    await page.mouse.click(x, y);
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('Suche: findet Termine, öffnet sie; Escape schließt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Suchtermin Zahnarzt', 9, 0, 30);
    await page.getByRole('button', { name: 'Suche', exact: true }).click();
    const dlg = page.getByRole('dialog', { name: 'Suche' });
    await dlg.getByLabel('Suchbegriff').fill('suchtermin');
    await expect(dlg.getByRole('button', { name: /Suchtermin Zahnarzt/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
  });

  test('Sanfte Übergänge: Blättern gleitet aus der Richtung herein, Tag/Woche/Monat zoomt; „Bewegung reduzieren“ ⇒ keine', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.cal-wrap')).toBeVisible();
    // jede gestartete Bewegung am Kalender mitschreiben (sie dauert nur ~0,2 s)
    await page.evaluate(() => {
      const w = window as unknown as { motions: string[] };
      w.motions = [];
      new MutationObserver(() => {
        const c = [...document.querySelector('.cal-wrap')!.classList].find((x) => x.startsWith('cal-') && x !== 'cal-wrap');
        if (c && w.motions.at(-1) !== c) w.motions.push(c);
      }).observe(document.querySelector('.cal-wrap')!, { attributes: true, attributeFilter: ['class'] });
    });
    const motions = () => page.evaluate(() => (window as unknown as { motions: string[] }).motions);
    await page.getByRole('button', { name: 'Weiter' }).click();
    await expect.poll(motions).toEqual(['cal-from-right']);
    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect.poll(motions).toEqual(['cal-from-right', 'cal-from-left']);
    await chooseView(page, 'Monat');
    await expect.poll(motions).toEqual(['cal-from-right', 'cal-from-left', 'cal-zoom-out']);
    await chooseView(page, 'Tag');
    await expect.poll(motions).toEqual(['cal-from-right', 'cal-from-left', 'cal-zoom-out', 'cal-zoom-in']);
    await expect.poll(() => page.evaluate(() => document.querySelector('.cal-wrap')!.className)).toBe('cal-wrap'); // danach aufgeräumt
    // „Bewegung reduzieren“ (iPad: Bedienungshilfen): Klasse ja, aber keine Animation
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Weiter' }).click();
    await expect.poll(motions).toEqual(['cal-from-right', 'cal-from-left', 'cal-zoom-out', 'cal-zoom-in', 'cal-from-right']);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.cal-wrap')!).animationName)).toBe('none');
  });

  test('Woche: die oberste sichtbare Stunde steht ganz unter der Ganztags-Zeile', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const body = page.locator('.tg-body');
    await expect(body).toBeVisible();
    const hidden = await body.evaluate((el) => {
      const top = el.getBoundingClientRect().top;
      // erste Stundenzahl, die (teilweise) im sichtbaren Bereich liegt
      const first = [...el.querySelectorAll('.hours span')].map((s) => s.getBoundingClientRect()).find((r) => r.bottom > top);
      return first ? top - first.top : 0;
    });
    expect(hidden).toBeLessThanOrEqual(0); // nichts von ihr oberhalb der Kante
  });
});
