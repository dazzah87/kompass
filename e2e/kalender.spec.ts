// Kalender: Ansichten (Tag, Monat, iPhone-Liste), Kopfzeile, Blättern, Suche. Woche: kalender-woche.spec.ts, Termine: kalender-termine.spec.ts
import {
  seedEventToday,
  test,
  expect,
  auth,
  IPAD,
  IPAD_PORTRAIT,
  IPHONE,
  chooseView,
  addEventToday,
  adminApi,
  expectTidyHeader,
  freshData,
  noon,
  settled,
  WEATHER,
} from './helpers.ts';
import { now } from './clock.ts';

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
    await expect(page.getByRole('button', { name: /^Zeitraum KW \d+, \d+\..*– Ansicht wählen$/ })).toBeVisible(); // vorgelesen: wie sichtbar, dazu der volle Zeitraum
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

  test('iPad: Kalender nutzt die Breite, Knöpfe mit Haarlinie, Ganztägiges so groß wie Termine', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 1024 }); // 13"-Wand-iPad
    // erst weiter, wenn der Live-Abgleich verbunden ist – sonst verpasst die Seite die Termine unten
    const live = page.waitForResponse((r) => r.url().endsWith('/api/stream'));
    await page.goto('/#/calendar');
    await live;
    const day = now();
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

  test('Tag am iPad: Ganztägiges als Leiste oben (Chips), nicht unter „Jetzt“/„Gleich“; mehrtägig mit Uhrzeit ebenso', async ({ page }) => {
    const d = now();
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

  test('Leerer Tag aus dem Monat: „Termin eintragen“ öffnet das Formular mit diesem Datum', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    await page.getByLabel('Weiter').click();
    await page.getByLabel('Weiter').click(); // Februar 2027
    await page.getByRole('button', { name: 'Mittwoch, 17. Februar, Tag öffnen' }).click();
    const day = page.getByRole('region', { name: 'Mittwoch, 17. Februar' });
    await expect(day).toContainText('Keine Termine an diesem Tag');
    const add = day.getByRole('button', { name: 'Termin eintragen' });
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await settled(page);
    await page.screenshot({ path: 'test-results/tag-leer-ipad.png' });
    await add.click();
    const form = page.getByRole('dialog');
    await expect(form.locator('input[type=date]').first()).toHaveValue('2027-02-17');
    await form.getByPlaceholder('Was? z. B. Fußball').fill('Neu am leeren Tag');
    await form.getByRole('button', { name: 'Speichern' }).click();
    await expect(day.locator('.dn-card', { hasText: 'Neu am leeren Tag' })).toBeVisible();
    await page.screenshot({ path: 'test-results/tag-termin-ipad.png' });
    await expect(add).toBeVisible(); // auch unter vorhandenen Terminen
    await page.getByRole('button', { name: 'Heute', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Gleich' }).getByRole('button', { name: 'Termin eintragen' })).toBeVisible();
  });

  test('Monat: Balken verdeckt in voller Kachel keinen Eintrag (Tageszahl schrumpft nicht)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const cell = page.locator('.mcell.today');
    await expect(cell.locator('.mmore')).toBeVisible(); // volle Kachel (setup.ts: zwölf Termine heute)
    const bar = page.locator('.mbar', { hasText: 'Ferienlager' }).first();
    // toPass: die Ansicht zoomt beim Wechsel noch kurz, erst danach stimmen beide Maße zusammen
    await expect(async () => {
      const barB = (await bar.boundingBox())!;
      const chipB = (await cell.locator('.mchip').first().boundingBox())!;
      expect(chipB.y).toBeGreaterThanOrEqual(barB.y + barB.height - 1);
    }).toPass({ timeout: 5000 });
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
    const id = await seedEventToday('Dienstreise', 8, 0, 58 * 60);
    await page.goto('/#/calendar');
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
      await page.getByRole('switch', { name: 'Kalenderwochen anzeigen' }).click();
      await page.goto('/#/calendar');
    };
    await toggle();
    await expect(page.locator('.mkw')).toHaveCount(0);
    await toggle();
    await expect(page.locator('.mkw')).toHaveCount(rows);
  });

  test('„Neu laden“ in der Leiste: scheitert der Abruf, sagt ein Hinweis es', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.route('**/api/calendars/refresh', (r) =>
      r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"Server nicht erreichbar"}' }),
    );
    await page.getByRole('button', { name: 'Neu laden' }).click();
    await expect(page.locator('.toast')).toContainText('Aktualisieren klappt gerade nicht');
  });

  test('„Neu laden“ in der Leiste fragt auch nach einer neuen Kompass-Version', async ({ page }) => {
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
    await page.getByRole('button', { name: 'Neu laden' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { swChecks: number }).swChecks)).toBeGreaterThan(before);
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
    await seedEventToday('Termin mit einem sehr langen Ort', 12, 30, 60);
    await page.goto('/#/calendar');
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
});
