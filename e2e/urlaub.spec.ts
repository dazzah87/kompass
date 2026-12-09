// Urlaubsansicht: einschalten, Jahr mit Urlauben/Ferien/Feiertagen, Brückentage, Tipp als Urlaub eintragen.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();

/** Einmal vorbereiten: Ansicht an, Schulferien Berlin (vorgegeben, ohne Internet), zwei Urlaube, ein Geburtstag */
async function prepare() {
  await adminApi('/settings', { features: { vacation: true }, holidays: { region: 'BE', public: true, school: true, schoolRegions: ['BE'] } }, 'PUT');
  const school = (name: string, start: string, end: string) => ({ name, start, end, kind: 'school', regions: ['BE'] });
  await adminApi('/test/holidays', [
    school('Weihnachtsferien', '2026-12-21', '2027-01-02'), school('Winterferien', '2027-02-01', '2027-02-06'),
    school('Osterferien', '2027-03-22', '2027-04-02'), school('Sommerferien', '2027-07-08', '2027-08-20'),
    school('Herbstferien', '2027-10-11', '2027-10-23'),
  ]);
  const members = await adminApi('/members', undefined, 'GET') as { id: string }[];
  await adminApi('/events', { title: 'Urlaub Ostsee', start: '2027-07-12', end: '2027-07-25', allDay: true, memberIds: [], vacation: true });
  await adminApi('/events', { title: 'Wandern', start: '2027-04-26', end: '2027-05-01', allDay: true, memberIds: [members[0]!.id], vacation: true });
  await adminApi(`/members/${members[1]!.id}`, { birthday: '2018-05-20' }, 'PATCH');
}

test.describe('Urlaubsansicht', () => {
  test.use({ storageState: auth('admin') });

  test('anfangs aus; eingeschaltet: Leiste „Urlaub“, Jahr, Tipps; Brückentag mit einem Tipp eintragen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('nav').getByRole('button', { name: 'Urlaub' })).toHaveCount(0);
    await prepare();
    await page.reload();
    await page.locator('nav').getByRole('button', { name: 'Urlaub' }).click();
    await expect(page.locator('.ym')).toHaveCount(12);
    await expect(page.locator('.plan-item', { hasText: 'Urlaub Ostsee' })).toContainText('gemeinsam');
    await expect(page.locator('.plan-head', { hasText: 'Urlaube' })).toContainText('15 Urlaubstage verplant'); // 5 + 10
    await expect(page.locator('.plan-item', { hasText: 'Sommerferien' })).toContainText('davon mit Urlaub');
    const bridge = page.locator('.plan-item', { hasText: 'Christi Himmelfahrt' });
    await expect(bridge).toContainText('1 Urlaubstag ⇒ 4 Tage frei');
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'test-results/urlaub-ipad.png' });
    // Tipp eintragen: Formular als Urlaub vorbelegt, speichern ⇒ Tipp verschwindet
    await bridge.getByRole('button', { name: /als Urlaub eintragen/ }).click();
    await expect(page.getByLabel('Titel')).toHaveValue('Urlaub');
    await expect(page.getByRole('switch', { name: 'Urlaub' })).toBeChecked();
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.plan-item', { hasText: 'Christi Himmelfahrt' })).toHaveCount(0);
    // nur der neue Urlaub: mit Netz kommen echte Berliner Schuldaten dazu, z. B. „Unterrichtsfreier Tag“ am selben Freitag
    const trip = page.locator('.plan-item', { has: page.locator('b', { hasText: /^Urlaub$/ }) });
    await expect(trip).toContainText('Fr 7.5.');
    await expect(trip).toContainText('Nutzer 2'); // Formular schlägt die eigene Person vor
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
    await p2.goto('/#/vacation');
    await expect(p2.locator('.ym')).toHaveCount(12);
    await expect(p2.getByRole('button', { name: /eintragen/i })).toHaveCount(0);
    await wall.close();
  });

  for (const [name, size] of [['iPad', IPAD], ['iPhone', IPHONE]] as const) {
    test(`${name}: Tage im Jahr groß genug zum Antippen (mind. 44 px hoch, 40 px breit)`, async ({ page }) => {
      await prepare();
      await page.setViewportSize(size);
      await page.goto('/#/vacation');
      const box = (await page.locator('[data-day="2027-06-09"]').boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(40);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nichts ragt seitlich heraus').toBe(true);
      await page.screenshot({ path: `test-results/urlaub-tage-${name}.png` });
    });
  }

  test('Urlaub direkt im Jahr: ersten und letzten Tag antippen ⇒ Formular mit diesen Tagen', async ({ page }) => {
    await prepare();
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.locator('[data-day="2027-06-11"]').click();
    await expect(page.locator('.vac-pick')).toContainText('Beginn 11.6.');
    await page.locator('[data-day="2027-06-07"]').click(); // auch rückwärts
    await expect(page.getByLabel('Titel')).toHaveValue('Urlaub');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.plan-item', { hasText: 'Mo 7.6. – Fr 11.6.' })).toContainText('5 Urlaubstage');
  });

  test('Gleiche Tage wie der Urlaub des anderen ⇒ ein Eintrag „Urlaub gemeinsam“', async ({ page }) => {
    await prepare();
    await adminApi('/events', { title: 'Urlaub', start: '2027-09-13', end: '2027-09-18', allDay: true, memberIds: ['m-2'], vacation: true });
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.locator('[data-day="2027-09-13"]').click();
    await page.locator('[data-day="2027-09-17"]').click();
    await page.locator('.modal .member-pick').getByRole('button', { name: 'Nutzer 1' }).click(); // für sich selbst
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByText('Zum vorhandenen Urlaub dazugelegt – jetzt „Urlaub gemeinsam“')).toBeVisible();
    const evs = await adminApi('/events?from=2027-09-01T00:00:00Z&to=2027-09-30T00:00:00Z', undefined, 'GET') as { title: string; memberIds: string[]; local?: { vacation?: boolean } }[];
    const vac = evs.filter((e) => e.local?.vacation);
    expect(vac).toHaveLength(1);
    expect(vac[0]).toMatchObject({ title: 'Urlaub gemeinsam' });
    expect(vac[0]!.memberIds.sort()).toEqual(['m-1', 'm-2']);
  });

  test('Urlaubstage je Elternteil: Anspruch eintragen ⇒ verplant/übrig je Jahr', async ({ page }) => {
    await prepare();
    // Eltern = Personen mit eigenem Login: Admin-Login mit Nutzer 1 verknüpfen
    const users = await adminApi('/users', undefined, 'GET') as { id: string; role: string }[];
    await adminApi(`/users/${users.find((u) => u.role === 'admin')!.id}`, { memberId: 'm-1' }, 'PATCH');
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    const field = page.getByLabel(/Urlaubstage im Jahr für/).first();
    await field.fill('30');
    await field.blur();
    const y2027 = page.locator('.allowance', { hasText: '2027' }).first();
    await expect(y2027).toContainText(/von 30 Urlaubstagen verplant · noch \d+/);
    await page.locator('.plan-list').screenshot({ path: 'test-results/urlaubstage-ipad.png' });
  });

  test('Pfeile springen einen Monat; Abschnitte rechts mit Symbol, großem Titel und Anzahl', async ({ page }) => {
    await prepare();
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    const first = page.locator('.ym h3').first();
    const before = await first.innerText();
    const second = await page.locator('.ym h3').nth(1).innerText();
    await page.getByLabel('Einen Monat weiter').click();
    await expect(first).toHaveText(second); // genau ein Monat weiter, nicht ein Jahr
    await page.getByLabel('Einen Monat zurück').click();
    await expect(first).toHaveText(before);
    const head = page.locator('.plan-head', { hasText: 'Urlaube' });
    await expect(head.locator('.plan-ico svg')).toBeVisible();
    expect(await head.locator('h3').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(17);
  });
});
