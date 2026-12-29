// Dienstreisen („Tagung“, „DGP“, „Dienstreise“, „Arbeitsessen“): Koffer im Kalender, „… auch weg“ am Arbeitsessen,
// in der Urlaubsplanung zählen Reisetage nicht als betreut, „Beide unterwegs“ und die Liste „Unterwegs“.
import { test, expect, auth, adminApi, IPAD, freshData, chooseView } from './helpers.ts';
import { now } from './clock.ts';

freshData();

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plus = (days: number) => {
  const d = now();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
};
/** Montag in etwa n Wochen */
const monday = (weeks: number) => {
  const d = plus(weeks * 7);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};
const at = (d: Date, days: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return key(x);
};

/** Zweites Elternteil: Login für Person 1 (Person 2 ist der Verwalter) */
async function twoParents() {
  await adminApi('/users', {
    username: 'elternteil2',
    displayName: 'Elternteil 2',
    role: 'admin',
    password: 'geheim-passwort-2',
    memberId: 'm-1',
  });
  await adminApi('/settings', { features: { vacation: true } }, 'PUT');
}

test.describe('Dienstreisen', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(twoParents);

  test('Kalender: Koffer am Tagungs-Balken, Besteck und „… auch weg“ am Arbeitsessen', async ({ page }) => {
    await adminApi('/events', { title: 'Tagung Mannheim', start: key(plus(0)), end: key(plus(2)), allDay: true, memberIds: ['m-2'] });
    const s = plus(0);
    s.setHours(19, 0, 0, 0);
    await adminApi('/events', {
      title: 'Arbeitsessen',
      start: s.toISOString(),
      end: new Date(+s + 2 * 3600_000).toISOString(),
      allDay: false,
      memberIds: ['m-1'],
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const bar = page.locator('.adbar.trip', { hasText: 'Tagung Mannheim' });
    await expect(bar.locator('.biz-mark')).toBeVisible();
    await expect(bar).not.toContainText('unterwegs');
    const dinner = page.locator('.blk', { hasText: 'Arbeitsessen' });
    await expect(dinner.locator('.biz-mark')).toBeVisible();
    await expect(dinner.locator('.away-chip')).toHaveText('Nutzer 2 auch weg');
    await page.screenshot({ path: 'test-results/dienstreisen-woche.png' });
  });

  test('Monat: eintägige ganztägige Dienstreise zeigt den Koffer auch als Eintrag (nicht nur als Balken)', async ({ page }) => {
    const d = plus(now().getDate() > 1 ? -1 : 1); // im laufenden Monat, nicht heute (dort ist die Kachel voll)
    await adminApi('/events', { title: 'Dienstreise Köln', start: key(d), end: at(d, 1), allDay: true, memberIds: ['m-2'] });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const chip = page.locator('.mchip', { hasText: 'Dienstreise Köln' });
    await expect(chip.locator('.biz-mark')).toBeVisible();
  });

  test('Urlaub planen: Reise im Urlaub ist eine Lücke mit Grund; „Beide unterwegs“ und „Unterwegs“', async ({ page }) => {
    const kita = monday(8); // zwei Wochen Kita geschlossen
    await adminApi('/events', { title: 'Kita geschlossen', start: at(kita, 0), end: at(kita, 12), allDay: true, memberIds: ['m-3'] });
    await adminApi('/events', { title: 'Urlaub', start: at(kita, 0), end: at(kita, 12), allDay: true, memberIds: ['m-2'], vacation: true });
    await adminApi('/events', { title: 'DGP Kongress', start: at(kita, 9), end: at(kita, 12), allDay: true, memberIds: ['m-2'] });
    const trip = monday(3); // Di–Do beide weg
    await adminApi('/events', { title: 'Dienstreise Berlin', start: at(trip, 1), end: at(trip, 4), allDay: true, memberIds: ['m-1'] });
    await adminApi('/events', { title: 'Tagung Leipzig', start: at(trip, 2), end: at(trip, 4), allDay: true, memberIds: ['m-2'] });
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.getByRole('tab', { name: 'Planen' }).click();
    const card = page.locator('.feed-card.care:not(.away)', { hasText: 'Kita-Schließzeit' });
    await expect(card).toContainText('3/10 Tage offen');
    const gap = card.locator('.care-gap');
    await expect(gap).toContainText('Nutzer 2 auf DGP Kongress');
    await expect(gap.getByRole('button', { name: /^Nutzer 2 / })).toBeDisabled();
    await expect(gap.getByRole('button', { name: /^Gemeinsam / })).toBeDisabled();
    await expect(gap.getByRole('button', { name: /^Nutzer 1 / })).toBeEnabled();
    await expect(card.locator('.mini-cal .biz')).toHaveCount(3);
    const both = page.locator('.feed-card.away');
    await expect(both).toContainText('Beide unterwegs');
    await expect(both).toContainText('2 Tage ohne Eltern');
    await expect(both.locator('.away-line')).toHaveCount(2);
    const side = page.locator('.plan-side .side-sec', { hasText: 'Unterwegs' });
    for (const t of ['Dienstreise Berlin', 'Tagung Leipzig', 'DGP Kongress']) await expect(side).toContainText(t);
    await expect(side.locator('small', { hasText: 'Nutzer' })).toHaveCount(0); // nur Datum, ohne Namen
    await page.screenshot({ path: 'test-results/dienstreisen-planen.png' });
  });

  test('Jahr: Reisetage in der Farbe der Person, beide weg = geteilt, Legende', { tag: '@safari' }, async ({ page }) => {
    const mo = monday(14);
    await adminApi('/events', { title: 'Dienstreise Hamburg', start: at(mo, 1), end: at(mo, 4), allDay: true, memberIds: ['m-1'] });
    await adminApi('/events', { title: 'Tagung Bonn', start: at(mo, 3), end: at(mo, 5), allDay: true, memberIds: ['m-2'] });
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    const day = (n: number) => page.locator(`[data-day="${at(mo, n)}"]`);
    const fill = (n: number) =>
      day(n).evaluate((el) => {
        const s = getComputedStyle(el);
        return { color: s.backgroundColor, layers: s.backgroundImage.match(/linear-gradient/g)?.length };
      });
    await expect(day(1)).toHaveClass(/\baway\b/);
    await expect(day(1)).toHaveAttribute('title', /Dienstreise Hamburg \(Nutzer 1\)/);
    const [one, both, two] = [await fill(1), await fill(3), await fill(4)];
    expect(one.layers).toBe(1); // nur die Streifen
    expect(both.layers).toBe(2); // Streifen über zwei Farben
    expect(one.color).not.toBe('rgba(0, 0, 0, 0)');
    expect(two.color).not.toBe(one.color);
    await expect(day(0)).not.toHaveClass(/\baway\b/);
    await expect(day(5)).not.toHaveClass(/\baway\b/);
    await expect(page.locator('.y-legend')).toContainText('Dienstreise');
    // die Legende erklärt genau das, was im gezeigten Jahr vorkommt
    const kinds = ['va', 'vp', 'away', 'ho', 'sc', 'bday'];
    const used = await page.locator('.year-grid').evaluate((el, k) => k.filter((c) => el.querySelector(`.yd.${c}`)), kinds);
    const told = await page.locator('.y-legend').evaluate((el, k) => k.filter((c) => el.querySelector(`.yd.${c}`)), kinds);
    expect(told).toEqual(used);
    expect(told.length).toBeLessThan(kinds.length);
    await expect(page.locator('.ym').last()).toBeInViewport({ ratio: 1 }); // weiter ohne Scrollen
  });

  test('„Name in Ort“ ohne das Wort Dienstreise: gestreift in Kalender und Jahr', async ({ page }) => {
    const mo = monday(1);
    // mit Uhrzeit (Mi 8 Uhr bis Fr 18 Uhr), wie Termine aus Google oft ankommen
    const time = (days: number, h: number) => new Date(new Date(`${at(mo, days)}T00:00:00`).setHours(h)).toISOString();
    await adminApi('/events', { title: 'Nutzer 1 in HH', start: time(2, 8), end: time(4, 18), allDay: false, memberIds: ['m-1'] });
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    for (const n of [2, 3, 4]) await expect(page.locator(`[data-day="${at(mo, n)}"]`)).toHaveClass(/\baway\b/);
    await page.getByRole('tab', { name: 'Planen' }).click();
    await expect(page.locator('.plan-side .side-sec', { hasText: 'Unterwegs' })).toContainText('Nutzer 1 in HH');
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await expect(page.locator('.adbar.trip', { hasText: 'Nutzer 1 in HH' }).locator('.biz-mark')).toBeVisible();
  });
});
