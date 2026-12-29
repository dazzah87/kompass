// Urlaubstage je Person: Verwalter trägt Anspruch und Resturlaub ein, „Planen“ rechnet den freien Rest aus.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, preparePage } from './helpers.ts';
import { now } from './clock.ts';

freshData();
const Y = now().getFullYear() + 1; // nächstes Jahr: in „Planen“ immer sichtbar, unabhängig vom heutigen Tag

/** Zweiter Montag im September (in Berlin ohne Feiertag) + n Tage */
const sept = (n: number) => {
  const d = new Date(Date.UTC(Y, 8, 8));
  d.setUTCDate(8 + ((8 - d.getUTCDay()) % 7) + n);
  return d.toISOString().slice(0, 10);
};
const holiday = (from: number, to: number, memberIds: string[]) =>
  adminApi('/events', { title: 'Urlaub', start: sept(from), end: sept(to), allDay: true, memberIds, vacation: true });

test.describe('Urlaubstage', () => {
  test.use({ storageState: auth('admin') });

  test('eintragen unter Familie, Rest je Jahr unter „Planen“, Wand-iPad sieht ihn auch', { tag: '@safari' }, async ({ page, browser }) => {
    await adminApi('/settings', { features: { vacation: true } }, 'PUT');
    const users = (await adminApi('/users', undefined, 'GET')) as { id: string; role: string }[];
    await adminApi(`/users/${users.find((u) => u.role === 'admin')!.id}`, { memberId: 'm-1' }, 'PATCH');
    await holiday(0, 5, ['m-1']); // Mo–Fr: 5 Tage
    await holiday(7, 9, []); // Mo, Di für alle: 2 Tage
    await page.setViewportSize(IPAD);
    await page.goto('/#/vacation');
    await page.getByRole('tab', { name: 'Planen' }).click();
    const card = page.locator('.leave');
    await card.getByRole('link', { name: 'Eintragen' }).click();

    const person = page.locator('.person', { hasText: 'Nutzer 1' });
    await person.locator('.person-head').click();
    const fill = async (label: string, v: string) => {
      const saved = page.waitForResponse((r) => r.url().endsWith('/leave') && r.request().method() === 'PUT');
      await person.getByLabel(label).fill(v);
      await person.getByLabel(label).blur();
      expect((await saved).status()).toBe(200);
    };
    await fill('Urlaubstage im Jahr für Nutzer 1', '30');
    await fill(`Resturlaub aus ${Y - 1} für Nutzer 1`, '2,5');
    await expect(person.getByLabel(`Resturlaub aus ${Y - 1} für Nutzer 1`)).toHaveValue('2,5');
    await page.screenshot({ path: 'test-results/urlaubstage-einstellung.png' });
    // Kind: kein Feld
    const kid = page.locator('.person', { hasText: 'Nutzer 3' });
    await kid.locator('.person-head').click();
    await expect(kid.getByLabel('Geburtstag')).toBeVisible();
    await expect(kid.getByLabel(/Urlaubstage/)).toHaveCount(0);

    await page.goto('/#/vacation');
    await page.getByRole('tab', { name: 'Planen' }).click();
    await expect(card.locator('.leave-row')).toContainText('30 verplant'); // laufendes Jahr: ohne den Resturlaub
    await card.getByRole('button', { name: String(Y) }).click();
    await expect(card.locator('.leave-row')).toContainText('noch 25,5');
    await expect(card.locator('.leave-row')).toContainText(`7 von 32,5 verplant (inkl. 2,5 aus ${Y - 1})`);
    await page.screenshot({ path: 'test-results/urlaubstage-ipad.png' });
    // weiterer Urlaub zählt sofort mit
    await holiday(9, 10, ['m-1']);
    await expect(card.locator('.leave-row')).toContainText('noch 24,5');
    // zu viel verplant
    await adminApi('/members/m-1/leave', { days: 4 }, 'PUT');
    await expect(card.locator('.leave-row')).toContainText('1,5 zu viel');

    await page.setViewportSize(IPHONE);
    await card.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await card.getByRole('button', { name: String(Y) }).boundingBox())!.height).toBeGreaterThanOrEqual(44);

    const wall = await browser.newContext({ storageState: auth('wall'), viewport: IPAD, baseURL: test.info().project.use.baseURL });
    const p2 = await wall.newPage();
    await preparePage(p2);
    await p2.addInitScript(() => localStorage.setItem('pk.kioskGuide', '1'));
    await p2.goto('/#/vacation');
    await p2.getByRole('tab', { name: 'Planen' }).click();
    await expect(p2.locator('.leave-row')).toContainText('Nutzer 1');
    await wall.close();
  });
});
