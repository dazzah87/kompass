// Kalender, Ansicht „Woche“: Raster, Termin-Blöcke, Ganztags-Zeile, Überschneidungen.
import {
  seedEventToday,
  test,
  expect,
  auth,
  IPAD,
  IPHONE,
  chooseView,
  addEventToday,
  adminApi,
  expectTidyHeader,
  freshData,
} from './helpers.ts';
import { now } from './clock.ts';

freshData();
// Jeder Test beginnt mit demselben Datenstand: Termine früherer Tests (gleiche Uhrzeit, Überschneidungen) machten
// Ergebnisse sonst von Reihenfolge, Wochentag und Aufteilung der Tests in GitHub abhängig
test.beforeEach(async () => {
  await adminApi('/test/reset');
});

test.describe('Kalender: Woche', () => {
  test.use({ storageState: auth('admin') });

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

  test('Woche Mo–So ist die Startansicht', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.dayhead')).toHaveCount(7);
    await expect(page.locator('.dayhead').first()).toContainText('Mo');
    await expectTidyHeader(page);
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

  test('Woche: Raster wächst mit den Terminen – Termin um 5 Uhr erweitert die immer sichtbaren 8–18 Uhr', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const id = await seedEventToday('Frühdienst', 5, 0, 30);
    await page.goto('/#/calendar');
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
    const id = await seedEventToday('Adventsmarktbesuch', 16, 0, 120);
    await page.goto('/#/calendar');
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
    const id = await seedEventToday('Langer Vormittag', 8, 30, 330); // läuft um 10 Uhr (2 h vor „jetzt“ = 12 Uhr)
    await page.goto('/#/calendar');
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
    // fehlt an einem Tag nur einer, steht er selbst da statt „+1 weitere“
    expect((await more.allTextContents()).filter((t) => t.startsWith('+1 '))).toEqual([]);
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
    // der Titel fällt zuerst auf, die Uhrzeit steht dünner darüber
    await expect(blk.locator('.bm')).toHaveCSS('font-weight', '500');
    await expect(blk.locator('.bt')).toHaveCSS('font-weight', '600');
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
    // Beginn ganz sichtbar oder (Titel braucht die Breite) ganz unter der Kachel, nie halb
    const [box, time] = await short.evaluate((el) => [el, el.querySelector('.bm')!].map((x) => x.getBoundingClientRect()));
    expect(time!.bottom <= box!.bottom + 1 || time!.top >= box!.bottom - 1).toBe(true);
  });

  test(
    'Woche: Titel kurzer Termine bekommt die volle Breite, wenn Beginn und Titel nicht zusammen passen',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 748 });
      const at = (h: number, m: number) => new Date(now().setHours(h, m, 0, 0)).toISOString();
      const add = async (title: string, h: number) =>
        ((await adminApi('/events', { title, start: at(h, 0), end: at(h, 30), allDay: false, memberIds: ['m-1'] })) as { id: string }).id;
      const ids = [await add('Telefonat Versicherung', 20), await add('Yoga', 21)];
      await page.goto('/#/calendar');
      await chooseView(page, 'Woche');
      const look = (title: string) =>
        page.locator('.blk.short', { hasText: title }).evaluate((el) => {
          const [b, bt, bm] = [el, el.querySelector('.bt')!, el.querySelector('.bm')!].map((x) => x.getBoundingClientRect());
          return { share: bt!.width / b!.width, timeShown: bm!.top < b!.bottom, timeFirst: bm!.right <= bt!.left };
        });
      const long = await look('Telefonat');
      expect(long.timeShown).toBe(false);
      expect(long.share).toBeGreaterThan(0.75);
      expect(await look('Yoga')).toMatchObject({ timeShown: true, timeFirst: true });
      for (const id of ids) await adminApi(`/events/${id}`, undefined, 'DELETE');
    },
  );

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
