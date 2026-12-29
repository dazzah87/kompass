// UI-Review Dez. 2026: verborgene frühe Termine, Stundenplan am Wochenende, iPhone-Kopfzeile, Nummern-Vorschläge, Hinweise am iPhone.
import { seedEventToday, test, expect, auth, IPAD, IPHONE, adminApi, freshData, withProblems } from './helpers.ts';
import { now } from './clock.ts';

freshData();
test.beforeEach(async () => {
  await adminApi('/test/reset');
});

test.describe('Feinschliff', () => {
  test.use({ storageState: auth('admin') });

  test('Woche: „↑ N früher“, wenn Termine oben verborgen sind; Antippen scrollt nach oben', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await seedEventToday('Frühsport', 5, 0, 45);
    await page.goto('/#/calendar');
    const body = page.locator('.tg-body');
    await expect(body.locator('.blk', { hasText: 'Frühsport' })).toHaveCount(1);
    await body.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const hint = page.locator('.tg-earlier button');
    await expect(hint).toContainText('früher');
    expect(
      await hint.evaluate((e) => parseFloat(getComputedStyle(e).borderTopLeftRadius) >= e.getBoundingClientRect().height / 2),
      'Pille (Fläche & Kreis)',
    ).toBe(true);
    await hint.click();
    await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBe(0);
    await expect(hint).toHaveCount(0); // ganz oben: nichts mehr verborgen (Gegenprobe)
  });

  test('Schalter sind Pillen wie alles zum Antippen (Formstil „Fläche & Kreis“)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    const sw = page.locator('.switch').first();
    await expect(sw).toBeVisible();
    expect(await sw.evaluate((e) => parseFloat(getComputedStyle(e).borderTopLeftRadius) >= e.getBoundingClientRect().height / 2)).toBe(
      true,
    );
  });

  test('Schule: am Sonntag die kommende Woche, zurückblättern geht', async ({ page }) => {
    const sunday = now();
    sunday.setDate(sunday.getDate() + ((7 - sunday.getDay()) % 7));
    sunday.setHours(18, 0, 0, 0);
    await page.clock.install({ time: sunday });
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    const monday = new Date(sunday);
    monday.setDate(sunday.getDate() + 1);
    const head = page.locator('.tt').getByText(`${monday.getDate()}.${monday.getMonth() + 1}.`, { exact: true });
    await expect(head).toBeVisible();
    await page.getByRole('button', { name: 'Zurück', exact: true }).click();
    await expect(head).toHaveCount(0);
    await page.getByRole('button', { name: 'Heute', exact: true }).click();
    await expect(head).toBeVisible();
  });

  test(
    'iPhone: Kalender-Kopfzeile in einer Zeile; „Heute“ im Ansicht-Menü, Personen hinter einem Knopf',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPHONE);
      await page.goto('/#/calendar');
      const period = page.getByRole('button', { name: /Ansicht wählen/ });
      const row = [
        period,
        page.getByRole('button', { name: 'Zurück' }),
        page.getByRole('button', { name: 'Weiter', exact: true }),
        page.getByRole('button', { name: 'Personen' }),
        page.getByRole('button', { name: 'Suche' }),
      ];
      const tops = await Promise.all(row.map(async (l) => Math.round((await l.boundingBox())!.y)));
      expect(new Set(tops).size, 'alle in einer Zeile').toBe(1);
      expect(tops[0]!, 'ganz oben, ohne Uhrzeile darüber').toBeLessThan(40);
      // Titel bleibt für VoiceOver
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Kalender');
      // Weiterblättern ⇒ Zeitraum in Messing; „Heute“ im Menü führt zurück
      await page.getByRole('button', { name: 'Weiter', exact: true }).click();
      await expect(period).toHaveClass(/\bhl\b/);
      await period.click();
      await page.locator('.popover').getByRole('button', { name: 'Heute' }).click();
      await expect(period).not.toHaveClass(/\bhl\b/);
      // Personen: Filter im Menü, Knopf zeigt „gefiltert“
      await page.getByRole('button', { name: 'Personen' }).click();
      await page.locator('.popover').getByRole('button', { name: 'Nutzer 1' }).click();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Personen – gefiltert' })).toBeVisible();
    },
  );

  test('Kopfzeile ruhig beim Bereichswechsel: Suche und Inhalt überall auf derselben Höhe', { tag: '@safari' }, async ({ page }) => {
    await adminApi('/settings', { features: { home: true, contacts: true, vacation: true } }, 'PUT');
    const top = async (sel: string) => Math.round((await page.locator(sel).first().boundingBox())!.y);
    // ohne Kalender-Knöpfe (die brauchen eine zweite Zeile) beginnt der Inhalt direkt unter der Titelzeile
    const areas = ['start', 'chores', 'lists', 'vacation', 'contacts', 'home', 'settings'];
    for (const [name, size] of Object.entries({ IPAD, IPHONE, wand: { width: 1024, height: 748 } })) {
      await page.setViewportSize(size);
      const search = new Set<number>();
      const body = new Set<number>();
      for (const a of areas) {
        await page.goto(`/#/${a}`);
        await expect(page.locator('.hdr-title h1')).toBeVisible();
        search.add(await top('.hdr [aria-label="Suche"]'));
        body.add(await top('.main-body'));
      }
      for (const a of ['calendar', 'school']) {
        await page.goto(`/#/${a}`);
        await page.locator('.hdr-ctrl').waitFor();
        search.add(await top('.hdr [aria-label="Suche"]'));
      }
      expect([...search], `${name}: Suche`).toHaveLength(1);
      expect([...body], `${name}: Inhalt`).toHaveLength(1);
    }
  });

  test('iPhone: Personen-Knopf auch in Aufgaben; Datum ganz oder gar nicht', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/chores');
    const cards = page.locator('.board > section');
    await expect(cards.nth(1)).toBeVisible();
    await page.getByRole('button', { name: 'Personen' }).click();
    await page.locator('.popover').getByRole('button', { name: 'Nutzer 1' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Personen – gefiltert' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Nutzer 2' })).toHaveCount(0);
    // schmales iPhone: das Datum verschwindet, statt abgeschnitten dazustehen
    await page.setViewportSize({ width: 320, height: 640 });
    const cut = await page.locator('.hdr-title').evaluate((t) => {
      const box = t.getBoundingClientRect();
      const d = t.querySelector('.hdr-day')!.getBoundingClientRect();
      return { right: d.right <= box.right + 1, whole: d.bottom <= box.bottom + 1, gone: d.top >= box.bottom - 1 };
    });
    expect(cut.gone || (cut.right && cut.whole)).toBe(true);
  });

  test('iPhone: Nummern-Vorschlag bricht nie mitten in der Nummer um', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await adminApi('/settings', { features: { contacts: true } }, 'PUT');
    await page.goto('/#/contacts');
    const nums = page.locator('.contacts-bar .ct-nobreak');
    await expect(nums.first()).toBeVisible();
    for (const n of await nums.all()) {
      const lines = await n.evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
      });
      expect(lines).toBe(1);
    }
  });

  test('iPhone: Knopf eines Hinweises steht unter dem Text', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await withProblems(page, () => [
      {
        id: 'x',
        action: 'features',
        title: 'Testhinweis',
        detail: 'Ein längerer Text, der am iPhone über mehrere Zeilen läuft und Platz braucht.',
      },
    ]);
    await page.goto('/#/settings');
    const row = page.locator('.problem', { hasText: 'Testhinweis' });
    const text = (await row.locator('.grow').boundingBox())!;
    const btn = (await row.locator('.btn').boundingBox())!;
    expect(btn.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
    expect(Math.abs(btn.x - text.x)).toBeLessThanOrEqual(2);
  });
  test(
    'iPhone-Leiste: alle Punkte gleich hoch, Beschriftungen auf einer Linie, Symbole gleich verteilt',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPHONE);
      await page.goto('/#/lists');
      const btns = page.locator('.side .nav-btn:visible');
      await expect(btns).toHaveCount(5);
      const boxes = await btns.evaluateAll((els) =>
        els.map((b) => {
          const r = b.getBoundingClientRect();
          const i = b.querySelector('svg')!.getBoundingClientRect();
          const l = b.querySelector('.nav-label')!.getBoundingClientRect();
          return { h: r.height, w: r.width, icon: i.height, iconMid: i.left + i.width / 2, label: l.top };
        }),
      );
      const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
      expect(spread(boxes.map((b) => b.h))).toBeLessThanOrEqual(0.5);
      expect(spread(boxes.map((b) => b.w))).toBeLessThanOrEqual(0.5);
      expect(spread(boxes.map((b) => b.icon))).toBeLessThanOrEqual(0.5); // Kompass „Start“ nicht größer als die anderen
      expect(spread(boxes.map((b) => b.label))).toBeLessThanOrEqual(0.5);
      const gaps = boxes.slice(1).map((b, i) => b.iconMid - boxes[i]!.iconMid);
      expect(spread(gaps)).toBeLessThanOrEqual(1);
    },
  );
});

test.describe('Durchgang mit dem Taste-Skill (28.12.2026)', () => {
  test.use({ storageState: auth('admin') });

  test('iPhone: „Neuer Termin“ steht mittig und ragt nicht über den Rand', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.locator('.menu-item', { hasText: 'Termin' }).first().click();
    const box = (await page.locator('.modal').boundingBox())!;
    expect(Math.abs(box.x - (IPHONE.width - box.x - box.width))).toBeLessThanOrEqual(1);
  });

  test('Notruf: Nummer steht groß über der Anleitung', async ({ page }) => {
    await adminApi('/settings', { features: { contacts: true } }, 'PUT');
    await adminApi('/contacts', { kind: 'emergency', name: 'Feuerwehr & Notarzt', phone: '112' });
    await page.setViewportSize(IPAD);
    await page.goto('/#/contacts');
    const num = page.locator('.ct-pane .ct-num');
    await expect(num).toHaveText('112');
    await expect(num).toHaveCSS('font-size', '32px');
    const guide = (await page.locator('.ct-pane .ct-guide').boundingBox())!;
    expect((await num.boundingBox())!.y).toBeLessThan(guide.y);
  });

  test('iPhone, Musik ohne Plex: Sender in zwei Spalten mit Namen', async ({ page }) => {
    await adminApi('/settings', { features: { home: true } }, 'PUT');
    await page.setViewportSize(IPHONE);
    await page.goto('/#/home');
    await expect(page.locator('.home-station-name').first()).toBeVisible();
    const [a, b, c] = await Promise.all([0, 1, 2].map((i) => page.locator('.home-station').nth(i).boundingBox()));
    expect(a!.y).toBe(b!.y);
    expect(c!.y).toBeGreaterThan(a!.y);
  });
});

test.describe('Durchgang mit Impeccable (28.12.2026)', () => {
  test.use({ storageState: auth('admin') });

  test('Neuer Termin: Tippen daneben schließt nur, solange nichts eingegeben ist', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const open = async () => {
      await page.getByRole('button', { name: 'Neu', exact: true }).click();
      await page.locator('.menu-item', { hasText: 'Termin' }).first().click();
    };
    const dlg = page.getByRole('dialog', { name: 'Neuer Termin' });
    await open();
    await expect(dlg).toBeVisible();
    await page.mouse.click(8, 400);
    await expect(dlg).toHaveCount(0);
    await open();
    await dlg.getByLabel('Titel').fill('Halb getippt');
    await page.mouse.click(8, 400);
    await expect(dlg.getByLabel('Titel')).toHaveValue('Halb getippt');
    await dlg.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(dlg).toHaveCount(0);
  });

  test('Titel fehlt: Hinweis direkt am Feld, Fokus springt hinein (Termin und Aufgabe)', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    for (const [area, item, name] of [
      ['calendar', 'Termin', 'Neuer Termin'],
      ['chores', '', 'Neue Aufgabe'],
    ] as const) {
      await page.goto(`/#/${area}`);
      if (item) {
        await page.getByRole('button', { name: 'Neu', exact: true }).click();
        await page.locator('.menu-item', { hasText: item }).first().click();
      } else await page.locator('.add-todo').first().click(); // iPhone, Aufgaben: kein runder Knopf
      const dlg = page.getByRole('dialog', { name });
      await dlg.getByRole('button', { name: 'Speichern' }).click();
      const title = dlg.getByLabel('Titel');
      await expect(title).toBeFocused();
      await expect(title).toHaveAttribute('aria-invalid', 'true');
      await expect(title).toHaveAccessibleDescription('Bitte einen Titel eingeben');
      await title.fill('x');
      await expect(dlg.getByText('Bitte einen Titel eingeben')).toHaveCount(0);
      await dlg.getByRole('button', { name: 'Abbrechen' }).click();
    }
  });

  test('iPhone-Liste: Ende dünner als der Beginn, „ganztägig“ passt in die Zeitspalte', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    const timed = page.locator('.ag-item', { hasText: 'Termin 12' }).first().locator('.ag-time');
    await expect(timed).toHaveCSS('font-weight', '700');
    await expect(timed.locator('small')).toHaveCSS('font-weight', '500');
    await expect(timed.locator('small')).toHaveCSS('font-size', '14px');
    const allDay = page.locator('.ag-item', { hasText: 'Gemeinsam' }).first().locator('.ag-time');
    // die echte Schrift der App: die breite Testschrift passt hier nicht
    await page.addStyleTag({ content: '* { font-family: var(--font) !important; }' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect(allDay).toHaveText('ganztägig');
    expect(await allDay.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });

  test('iPhone quer: Leiste lässt sich bis „Neu“ schieben', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/#/calendar');
    const neu = page.getByRole('button', { name: 'Neu', exact: true });
    await neu.scrollIntoViewIfNeeded();
    await expect(neu).toBeInViewport({ ratio: 1 });
    await neu.click();
    await expect(page.locator('.menu-item').first()).toBeVisible();
  });

  test('Personen oben nur, wo die Auswahl etwas bewirkt', async ({ page }) => {
    await adminApi('/settings', { features: { home: true, contacts: true, vacation: true } }, 'PUT');
    await page.setViewportSize(IPAD);
    for (const [area, n] of [
      ['chores', 1],
      ['home', 0],
      ['contacts', 0],
      ['vacation', 0],
    ] as const) {
      await page.goto(`/#/${area}`);
      await expect(page.locator('.gear').first()).toBeVisible();
      await expect(page.locator('.family-bar')).toHaveCount(n);
    }
  });
});
