// Kalender: Termine anlegen, ändern, ziehen, löschen und zurückholen; Formular, Karte im Termin.
import { join } from 'node:path';
import {
  seedEventToday,
  test,
  expect,
  auth,
  IPAD,
  IPHONE,
  chooseView,
  gridToTop,
  addEventToday,
  adminApi,
  freshData,
  noon,
  trackFetches,
  fetchCount,
  grab,
} from './helpers.ts';
import { UNDO_MS } from '../src/lib/undo.ts';
import { now } from './clock.ts';

freshData();
// Jeder Test beginnt mit demselben Datenstand: Termine früherer Tests (gleiche Uhrzeit, Überschneidungen) machten
// Ergebnisse sonst von Reihenfolge, Wochentag und Aufteilung der Tests in GitHub abhängig
test.beforeEach(async () => {
  await adminApi('/test/reset');
});

test.describe('Kalender: Termine', () => {
  test.use({ storageState: auth('admin') });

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
      q = `from=${new Date(+now() - 2 * day).toISOString()}&to=${new Date(+now() + 2 * day).toISOString()}`;
    const all = (await adminApi(`/events?${q}`, undefined, 'GET')) as { title: string }[];
    expect(all.filter((e) => e.title === 'Doppelt getippt')).toHaveLength(1);
  });

  test('Antwort beim Speichern geht verloren: nochmal „Speichern“ legt keinen zweiten Termin an', async ({ page }) => {
    await page.setViewportSize(IPAD);
    let lost = false;
    await page.route('**/api/events', async (r) => {
      if (r.request().method() !== 'POST' || lost) return r.fallback();
      lost = true;
      await r.fetch(); // kommt am Server an, die App erfährt es nicht
      return r.abort('connectionreset');
    });
    await page.goto('/#/calendar');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
    const dlg = page.getByRole('dialog', { name: 'Neuer Termin' });
    await dlg.getByLabel('Titel').fill('Antwort verloren');
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await expect(dlg.getByRole('alert')).toBeVisible();
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await expect(dlg).toHaveCount(0);
    const day = 86400_000,
      q = `from=${new Date(+now() - 2 * day).toISOString()}&to=${new Date(+now() + 2 * day).toISOString()}`;
    const all = (await adminApi(`/events?${q}`, undefined, 'GET')) as { title: string }[];
    expect(all.filter((e) => e.title === 'Antwort verloren')).toHaveLength(1);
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
    await seedEventToday('Zweimal-Zug', 8, 0, 60);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const blk = page.locator('.blk', { hasText: 'Zweimal-Zug' });
    await gridToTop(page);
    // Neuladen der Termine nach dem ersten Zug kommt erst spät an (langsames Netz)
    await page.route('**/api/events?*', async (r) => {
      await new Promise((ok) => setTimeout(ok, 4000));
      await r.continue().catch(() => {});
    });
    const drag = async () => {
      const box = await grab(page, blk);
      await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 });
      await page.mouse.up();
    };
    await drag();
    await expect(page.locator('.toast')).toContainText('09:00–10:00');
    await drag();
    await expect(page.locator('.toast')).toContainText('10:00–11:00');
    await expect(page.locator('.toast')).not.toContainText('anderen Gerät');
  });

  test('Neu → Termin beginnt zur nächsten vollen Stunde, nicht minutengenau', async ({ page }) => {
    await page.clock.setSystemTime(new Date(now().setHours(12, 52, 0, 0))); // „krumme“ Uhrzeit
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
    await expect(page.getByLabel('Beginn Uhrzeit')).toHaveValue(/^\d\d:00$/); // volle Stunde (Testrechner und Browser können andere Zeitzonen haben)
  });

  test('Termin aus einem Abo mit Link: Knopf „Zu-/Absage in SpielerPlus“ öffnet das Original in neuem Tab', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const start = now();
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
    await page.getByRole('button', { name: 'Wöchentlich' }).click(); // Knöpfe wie bei Aufgaben, keine Liste
    await expect(page.getByRole('button', { name: 'Wöchentlich', pressed: true })).toBeVisible();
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
    await page.clock.setFixedTime(new Date(now().setHours(5, 0))); // früh: Vorbeies weicht im Monat zuerst
    await chooseView(page, 'Monat');
    await expect(page.locator('.mchip.clash', { hasText: 'Yoga' }).getByRole('img', { name: 'Überschneidung' })).toBeVisible();
    await page.setViewportSize(IPHONE);
    await chooseView(page, 'Woche');
    await expect(page.locator('.ag-item.clash', { hasText: 'Elternabend' }).getByRole('img', { name: 'Überschneidung' })).toBeVisible();
  });

  test('Ziehen ohne Netz: Meldung, Termin springt an die alte Stelle zurück', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await seedEventToday('Offline-Zieh', 8, 0, 60);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const blk = page.locator('.blk', { hasText: 'Offline-Zieh' });
    await gridToTop(page);
    await page.route('**/api/**', (r) => r.abort('internetdisconnected')); // Speichern und Neuladen scheitern
    const box = await grab(page, blk);
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.toast')).toContainText('nicht verschoben');
    await expect(blk.locator('.bm')).toHaveText('08:00 – 09:00');
  });

  test('Ziehen, während ein anderes Gerät den Termin geändert hat: nicht still überschrieben, Termin springt zurück', async ({ page }) => {
    await page.route('**/api/stream', (r) => r.abort()); // dieses Gerät erfährt von der Änderung am Handy nichts
    await page.setViewportSize(IPAD);
    const id = await seedEventToday('Konflikt-Zug', 8, 0, 60);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const blk = page.locator('.blk', { hasText: 'Konflikt-Zug' });
    await gridToTop(page);
    const before = (await adminApi(`/events/${id}`, { notes: 'am Handy ergänzt' }, 'PATCH')) as { start: string };
    const box = await grab(page, blk);
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.toast')).toContainText(
      'nicht verschoben – Dieser Termin wurde inzwischen auf einem anderen Gerät geändert',
    );
    const saved = (await adminApi(
      `/events?from=${new Date(+now() - 86_400_000).toISOString()}&to=${new Date(+now() + 86_400_000).toISOString()}`,
      undefined,
      'GET',
    )) as { id: string; start: string; notes?: string }[];
    const ev = saved.find((e) => e.id === id)!;
    expect(ev.start).toBe(before.start); // nicht verschoben
    expect(ev.notes).toBe('am Handy ergänzt'); // Änderung des Handys bleibt
  });

  test('Termin lange halten und ziehen: verschoben, mit Rückgängig', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await seedEventToday('Zieh-Test', 8, 0, 60);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche'); // Zeitraster (Tag zeigt am iPad „Jetzt & gleich“)
    const blk = page.locator('.blk', { hasText: 'Zieh-Test' });
    await gridToTop(page);
    const box = await grab(page, blk);
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 }); // +1 Std. (46 px je Stunde bei „Normal“)
    await page.mouse.up();
    await expect(page.locator('.toast')).toContainText('09:00–10:00');
    await expect(page.locator('.modal')).toHaveCount(0); // kein Formular nach dem Ziehen
    // nur lange halten, nicht bewegen: nichts speichern, keine Meldung
    await page.getByRole('button', { name: 'Rückgängig' }).waitFor({ state: 'detached', timeout: 8000 });
    await grab(page, blk);
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page.locator('.toast')).toHaveCount(0);
    await page.reload();
    await chooseView(page, 'Woche');
    await expect(blk.locator('.bm')).toHaveText('09:00 – 10:00'); // eine Stunde: wie alle „von – bis“ über dem Titel
    // Rückgängig nach erneutem Ziehen
    await gridToTop(page);
    const b2 = await grab(page, blk);
    await page.mouse.move(b2.x + b2.width / 2, b2.y + 10 + 29, { steps: 4 });
    await page.mouse.up();
    const saved = page.waitForResponse((r) => r.request().method() !== 'GET' && r.url().includes('/api/'));
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await saved;
    await page.reload();
    await chooseView(page, 'Woche');
    await expect(blk.locator('.bm')).toHaveText('09:00 – 10:00'); // eine Stunde: wie alle „von – bis“ über dem Titel
  });

  test('Termin über Mitternacht: „ab“/„bis“ statt „22:00 – 01:00“; Warnzeichen wird im Termin erklärt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await seedEventToday('Nachtfahrt', 22, 0, 180);
    await page.goto('/#/calendar');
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
});
