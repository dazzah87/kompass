// Urlaubsansicht: einschalten, Jahr mit Urlauben/Ferien/Feiertagen, Brückentage, Tipp als Urlaub eintragen.
import type { Locator } from '@playwright/test';
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, settled, preparePage } from './helpers.ts';
import { now } from './clock.ts';

freshData();

/** Einmal vorbereiten: Ansicht an, Schulferien Berlin (vorgegeben, ohne Internet), zwei Urlaube, ein Geburtstag */
async function prepare() {
  await adminApi(
    '/settings',
    { features: { vacation: true }, holidays: { region: 'BE', public: true, school: true, schoolRegions: ['BE'] } },
    'PUT',
  );
  const school = (name: string, start: string, end: string) => ({ name, start, end, kind: 'school', regions: ['BE'] });
  await adminApi('/test/holidays', [
    school('Weihnachtsferien', '2026-12-21', '2027-01-02'),
    school('Winterferien', '2027-02-01', '2027-02-06'),
    school('Osterferien', '2027-03-22', '2027-04-02'),
    school('Sommerferien', '2027-07-08', '2027-08-20'),
    school('Pfingstferien', '2027-05-18', '2027-05-18'),
    school('Herbstferien', '2027-10-11', '2027-10-23'),
  ]);
  const members = (await adminApi('/members', undefined, 'GET')) as { id: string }[];
  await adminApi('/events', {
    title: 'Urlaub Ostsee',
    start: '2027-07-12',
    end: '2027-07-25',
    allDay: true,
    memberIds: [],
    vacation: true,
  });
  await adminApi('/events', {
    title: 'Wandern',
    start: '2027-04-26',
    end: '2027-05-01',
    allDay: true,
    memberIds: [members[0]!.id],
    vacation: true,
  });
  await adminApi(`/members/${members[1]!.id}`, { birthday: '2018-05-20' }, 'PATCH');
}

test.describe('Urlaubsansicht', () => {
  test.use({ storageState: auth('admin') });

  test('anfangs aus; eingeschaltet: Leiste „Urlaub“, Jahr, Tipps; Brückentag mit einem Tipp eintragen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('nav').getByRole('button', { name: 'Vorfreude' })).toHaveCount(0);
    await prepare();
    await page.reload();
    await page.locator('nav').getByRole('button', { name: 'Vorfreude' }).click();
    await expect(page.locator('.ym')).toHaveCount(12);
    await expect(page.locator('.ym').last()).toBeInViewport({ ratio: 1 }); // Seite „Jahr“: alle zwölf Monate ohne Scrollen
    await page.getByRole('tab', { name: 'Planen' }).click();
    // links nur die Ferien; Urlaub in den Ferien steht in deren Karte
    const summer = page.locator('.feed-card.care', { hasText: 'Sommerferien' });
    const sToggle = summer.getByRole('button', { name: /^Sommerferien (auf|zu)klappen$/ });
    if ((await sToggle.getAttribute('aria-expanded')) === 'false') await sToggle.click();
    await expect(summer.locator('.care-trips')).toContainText('Familie (12.7.–24.7.)'); // nur wer und wann
    await expect(summer).toContainText('22/32 Tage offen');
    // rechts: Brückentag mit Kalendervorschau (Feiertag, der Urlaubstag, Wochenende)
    const bridge = page.locator('.plan-side .feed-card.bridge', { hasText: 'Christi Himmelfahrt' });
    await expect(bridge).toContainText('1 Urlaubstag ⇒ 4 Tage frei');
    await expect(bridge.locator('.mini-cal .take')).toHaveText('7');
    await expect(bridge.locator('.mini-cal .hol')).toHaveText('6');
    await settled(page);
    await page.screenshot({ path: 'test-results/urlaub-ipad.png' });
    await expect(bridge.getByRole('button')).toHaveCount(0); // nur Vorschlag, eintragen über „Urlaub eintragen“
    await expect(bridge.locator('.bridge-tag')).toHaveText('Vorschlag');
  });

  test('iPhone: alles untereinander, ohne Überlauf; Wand-iPad sieht keinen „Eintragen“-Knopf', async ({ page, browser }) => {
    await prepare();
    await page.setViewportSize(IPHONE);
    await page.goto('/#/vacation');
    await expect(page.locator('.ym').first()).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(over).toBe(false);
    await page.screenshot({ path: 'test-results/urlaub-iphone.png' });
    const wall = await browser.newContext({ storageState: auth('wall'), viewport: IPAD, baseURL: test.info().project.use.baseURL });
    const p2 = await wall.newPage();
    await preparePage(p2);
    await p2.goto('/#/vacation');
    await expect(p2.locator('.ym')).toHaveCount(12);
    await expect(p2.getByRole('button', { name: /eintragen/i })).toHaveCount(0);
    await wall.close();
  });

  test('Jahr am iPad: zwölf Monate ohne Scrollen, Tage kompakt; iPhone: Tage mind. 44 px hoch', async ({ page }) => {
    await prepare();
    await page.setViewportSize(IPAD);
    await page.goto('/#/start'); // lädt die Stile der Startseite – sie dürfen das Jahr nicht verändern
    await expect(page.locator('.bd')).toBeVisible();
    await page.locator('nav').getByRole('button', { name: 'Vorfreude' }).click();
    await expect(page.locator('.ym').last()).toBeInViewport({ ratio: 1 });
    const pad = (await page.locator('[data-day="2027-06-09"]').boundingBox())!;
    expect(pad.width).toBeGreaterThanOrEqual(30); // bewusst kompakt (Überblick zuerst, entschieden 9.12.2026)
    expect(pad.height).toBeGreaterThanOrEqual(18);
    // auch ein Geburtstag (20.5.) ist nur ein Tag mit Punkt und verschiebt seinen Monat nicht
    expect((await page.locator('[data-day="2027-05-20"]').boundingBox())!.width).toBeCloseTo(pad.width, 0);
    await page.screenshot({ path: 'test-results/urlaub-tage-iPad.png' });
    await page.setViewportSize(IPHONE);
    const phone = (await page.locator('[data-day="2027-06-09"]').boundingBox())!;
    expect(phone.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nichts ragt seitlich heraus').toBe(true);
  });

  test('Urlaub direkt im Jahr mit der Tastatur: ein Halt in der Tab-Reihe, Pfeile wandern, Eingabe wählt', async ({ page }) => {
    await prepare();
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    const day = (d: string) => page.locator(`.year-grid [data-day="${d}"]`);
    await expect(page.locator('.year-grid [tabindex="0"]')).toHaveCount(1);
    await day('2027-05-31').focus();
    await day('2027-05-31').click();
    await expect(page.locator('.vac-pick')).toContainText('Beginn 31.5.');
    await page.keyboard.press('ArrowRight');
    await expect(day('2027-06-01')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(day('2027-06-08')).toBeFocused();
    await expect(page.locator('.year-grid [tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Titel')).toHaveValue('Urlaub');
  });

  test('Urlaub direkt im Jahr: ersten und letzten Tag antippen ⇒ Formular mit diesen Tagen', async ({ page }) => {
    await prepare();
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.locator('[data-day="2027-06-11"]').click();
    await expect(page.locator('.vac-pick')).toContainText('Beginn 11.6.');
    await page.locator('[data-day="2027-06-07"]').click(); // auch rückwärts
    await expect(page.getByLabel('Titel')).toHaveValue('Urlaub');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('tab', { name: 'Planen' }).click();
    await expect(page.locator('.side-line', { hasText: '7.6.–11.6.' })).toBeVisible();
  });

  test('Gleiche Tage wie der Urlaub des anderen ⇒ ein Eintrag „Urlaub gemeinsam“', async ({ page }) => {
    await prepare();
    await adminApi('/events', {
      title: 'Urlaub',
      start: '2027-09-13',
      end: '2027-09-18',
      allDay: true,
      memberIds: ['m-2'],
      vacation: true,
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.locator('[data-day="2027-09-13"]').click();
    await page.locator('[data-day="2027-09-17"]').click();
    await page.locator('.modal .member-pick').getByRole('button', { name: 'Nutzer 1' }).click(); // für sich selbst
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByText('Zum vorhandenen Urlaub dazugelegt – jetzt „Urlaub gemeinsam“')).toBeVisible();
    const evs = (await adminApi('/events?from=2027-09-01T00:00:00Z&to=2027-09-30T00:00:00Z', undefined, 'GET')) as {
      title: string;
      memberIds: string[];
      local?: { vacation?: boolean };
    }[];
    const vac = evs.filter((e) => e.local?.vacation);
    expect(vac).toHaveLength(1);
    expect(vac[0]).toMatchObject({ title: 'Urlaub gemeinsam' });
    expect(vac[0]!.memberIds.sort()).toEqual(['m-1', 'm-2']);
  });

  test('Ferienbetreuung: offene Ferientage je Schulferien, Vorschlag für ein Elternteil, „Eintragen“ belegt Urlaub vor', async ({
    page,
  }) => {
    await prepare();
    const users = (await adminApi('/users', undefined, 'GET')) as { id: string; role: string }[];
    await adminApi(`/users/${users.find((u) => u.role === 'admin')!.id}`, { memberId: 'm-1' }, 'PATCH');
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.getByRole('tab', { name: 'Planen' }).click();
    // Sommerferien Do 8.7. – Fr 20.8.2027 (32 Arbeitstage), Urlaub Ostsee Mo 12.7. – Sa 24.7. für alle (10 Arbeitstage)
    const summer = page.locator('.feed-card.care', { hasText: 'Sommerferien' });
    await expect(summer).toContainText('22/32 Tage offen');
    // auf- und zuklappen: zu nur die Kopfzeile, auf Kalender und darunter alle Lücken
    const toggle = summer.getByRole('button', { name: /^Sommerferien (auf|zu)klappen$/ });
    if ((await toggle.getAttribute('aria-expanded')) === 'true') await toggle.click();
    await expect(summer.locator('.mini-cal, .care-gap')).toHaveCount(0);
    await summer.getByRole('button', { name: 'Sommerferien aufklappen' }).click();
    await expect(summer.locator('.mini-cal :is(.all, .one)')).toHaveCount(10);
    expect(await summer.locator('.care-gap').count()).toBeGreaterThan(1);
    // nichts vorausgewählt, kein Vorschlag, „Gemeinsam“ gibt es immer
    await expect(summer.locator('.care-gap').first()).toContainText('Do 8.7. – Fr 9.7. · 2 Tage niemand frei');
    await expect(summer.getByRole('button', { name: 'Gemeinsam Do 8.7. – Fr 9.7. eintragen' })).toBeVisible();
    const suggested = summer.getByRole('button', { name: 'Nutzer 1 Do 8.7. – Fr 9.7. eintragen' });
    await expect(summer.locator('.care-gap').first()).not.toContainText('Vorschlag');
    await expect(summer.locator('.who-pick .btn:not(.ghost)')).toHaveCount(0);
    await expect(summer.locator('.mini-cal small').first()).toHaveText('KW 27');
    await suggested.click();
    await expect(page.getByRole('switch', { name: 'Urlaub' })).toBeChecked();
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(summer).toContainText('20/32 Tage offen');
    await page.screenshot({ path: 'test-results/ferienbetreuung-ipad.png' });
  });

  test('Pfeile springen einen Monat; Planen: Ferien je Monat, rechts Überblick und Brückentage', async ({ page }) => {
    await prepare();
    await page.setViewportSize(IPAD);
    // Pfeile wie im Kalender (gleiche Größe, Rand und Schatten)
    const look = (label: string) =>
      page.getByLabel(label, { exact: true }).evaluate((e) => {
        const s = getComputedStyle(e);
        return [s.width, s.height, s.borderTopWidth, s.boxShadow, s.backgroundColor, s.color];
      });
    await page.goto('/#/calendar');
    const arrow = await look('Weiter');
    await page.goto('/#/vacation');
    expect(await look('Einen Monat weiter')).toEqual(arrow);
    // iPhone: der Zeitraum steht in einer Zeile zwischen den Pfeilen, die Seitenwahl steht darüber wie im Kalender und überdeckt nichts
    await page.setViewportSize(IPHONE);
    const at = async (l: Locator) => (await l.boundingBox())!;
    const [prev, title, next, tabs] = [
      await at(page.getByLabel('Einen Monat zurück')),
      await at(page.locator('.vac-head h2')),
      await at(page.getByLabel('Einen Monat weiter')),
      await at(page.locator('.vac-head .seg')),
    ];
    expect(title.x).toBeGreaterThanOrEqual(prev.x + prev.width);
    expect(next.x).toBeGreaterThanOrEqual(title.x + title.width);
    expect(title.height).toBeLessThan(prev.height);
    expect(prev.y).toBeGreaterThanOrEqual(tabs.y + tabs.height);
    await page.setViewportSize(IPAD);
    const first = page.locator('.ym h3').first();
    const before = await first.innerText();
    const second = await page.locator('.ym h3').nth(1).innerText();
    await page.getByLabel('Einen Monat weiter').click();
    await expect(first).toHaveText(second); // genau ein Monat weiter, nicht ein Jahr
    await page.getByLabel('Einen Monat zurück').click();
    await expect(first).toHaveText(before);
    // Jahr: 12 Monate; Planen: 13 Monate (im Dezember auch die Weihnachtsferien des nächsten Jahres)
    const M = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez'];
    const ahead = (n: number) => {
      const d = now();
      d.setDate(1);
      d.setMonth(d.getMonth() + n);
      return `${M[d.getMonth()]} ${d.getFullYear()}`;
    };
    await expect(page.locator('.vac-head h2')).toHaveText(`${ahead(0)} – ${ahead(11)}`);
    await page.getByRole('tab', { name: 'Planen' }).click();
    await expect(page.locator('.vac-head h2')).toHaveText(`${ahead(0)} – ${ahead(12)}`);
    await expect(page.locator('.feed-month').first()).toBeVisible();
    await expect(page.locator('.plan-side h3', { hasText: 'Ferienbetreuung' })).toBeVisible();
    await expect(page.locator('.plan-side h3', { hasText: 'Legende' })).toHaveCount(0); // bewusst ohne Legende
  });

  test('Kita-Kind: Betreuung nach den Kita-Schließzeiten statt nach den Schulferien', async ({ page }) => {
    await prepare();
    const users = (await adminApi('/users', undefined, 'GET')) as { id: string; role: string }[];
    await adminApi(`/users/${users.find((u) => u.role === 'admin')!.id}`, { memberId: 'm-1' }, 'PATCH');
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.getByRole('tab', { name: 'Planen' }).click();
    await expect(page.locator('.plan-basis')).toContainText('Betreuung nach den Schulferien');
    await adminApi('/events', {
      title: 'Kita geschlossen (Sommerschließzeit der Einrichtung, Turnus B)',
      start: '2027-07-05',
      end: '2027-07-26',
      allDay: true,
      memberIds: [],
    });
    await expect(page.locator('.plan-basis')).toContainText('Kita-Schließzeiten');
    // Kita-Schließzeit zählt; Schulferien davor/darin stehen nur zur Übersicht („Kita offen“), die danach zählen
    const kita = page.locator('.feed-card.care:not(.info)').first();
    await expect(kita).toContainText('Kita-Schließzeit');
    await expect(page.locator('.feed-card.care.info', { hasText: 'Osterferien' })).toContainText('Kita offen');
    await expect(page.locator('.feed-card.care.info', { hasText: 'Pfingstferien' }).locator('h3 small')).toHaveText('18.5.'); // ein Tag: kein „18.5.–18.5.“
    // Sommerferien berühren die Schließzeit: keine „Kita offen“-Karte, aber der Rest nach der letzten Schließzeit zählt (bis Schulstart)
    await expect(page.locator('.feed-card.care.info', { hasText: 'Sommerferien' })).toHaveCount(0);
    await expect(page.locator('.feed-card.care:not(.info)', { hasText: 'Sommerferien' }).locator('h3 small')).toContainText('26.7.–');
    await expect(page.locator('.feed-card.care.info', { hasText: 'Osterferien' })).toHaveCount(1);
    await expect(page.locator('.feed-card.care:not(.info)', { hasText: 'Herbstferien' })).toContainText('Tage offen');
    const head = kita.locator('header');
    await expect(head.locator('h3 span')).toHaveText('Kita-Schließzeit');
    // Kopf bleibt einzeilig: Titel, Stand und Pfeil auf einer Höhe
    const [t, b] = [await head.locator('h3').boundingBox(), await head.locator('.care-toggle').boundingBox()];
    expect(Math.abs(t!.y + t!.height / 2 - (b!.y + b!.height / 2))).toBeLessThan(4);
    await expect(page.locator('.plan-bar').first()).toContainText('5.7.–25.7.');
    await expect(page.locator('.plan-bar', { hasText: 'Oster' })).toHaveCount(0); // Übersichts-Ferien zählen nicht
    await page.screenshot({ path: 'test-results/kita-schulferien-ipad.png', fullPage: true });
    // Schließzeit erst hinter dem sichtbaren Jahr: Kind ist dann noch in der Kita ⇒ auch die Herbstferien nur zur Übersicht
    await adminApi('/events', {
      title: 'Kita geschlossen (Jahreswechsel)',
      start: '2027-12-24',
      end: '2028-01-03',
      allDay: true,
      memberIds: [],
    });
    await expect(page.locator('.feed-card.care.info', { hasText: 'Herbstferien' })).toContainText('Kita offen');
  });
});
