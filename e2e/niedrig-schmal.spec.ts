// Wenig Platz: iPhone im Querformat (breit, aber niedrig), Datumsfelder am iPhone, zwei Termine nebeneinander am Wand-iPad.
import { adminApi, auth, chooseView, expect, freshData, IPHONE, seedEventToday, settled, test } from './helpers.ts';
import type { Page } from '@playwright/test';

freshData();
test.use({ storageState: auth('admin') });
test.beforeAll(async () => {
  await adminApi('/settings', { features: { vacation: true } }, 'PUT');
});

const QUER = { width: 844, height: 390 };
/** die echte Schrift der App statt der breiten Testschrift */
const appFont = async (page: Page) => {
  await page.addStyleTag({ content: '* { font-family: var(--font) !important; }' });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await settled(page);
};

test(
  'iPhone quer: Jahr lesbar – Wochen liegen nicht übereinander, Tage tippgroß, letzter Monat erreichbar',
  { tag: '@safari' },
  async ({ page }) => {
    await page.setViewportSize(QUER);
    await page.goto('/#/vacation');
    await expect(page.locator('.ym')).toHaveCount(12);
    const day = (n: number) =>
      page
        .locator('.ym')
        .first()
        .locator('.yd', { hasText: new RegExp(`^${n}$`) });
    const [a, b] = [(await day(9).boundingBox())!, (await day(16).boundingBox())!];
    expect(b.y - a.y).toBeGreaterThanOrEqual(44);
    expect(a.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('.vacation')).toHaveClass(/sh-down/); // Hinweis aufs Weiterscrollen
    await expect(page.locator('.sh-mark')).toBeVisible();
    const last = page.locator('.ym').last().locator('[data-day]').last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  },
);

test('iPhone quer: Startseite passt in die Breite', async ({ page }) => {
  await page.setViewportSize(QUER);
  await page.goto('/#/start');
  await expect(page.locator('.st-tile').first()).toBeVisible();
  await appFont(page);
  expect(await page.locator('.start').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

test('iPhone: ganztägiger Termin – „Von“ und „Bis“ bleiben im Fenster', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize({ ...IPHONE, width: 375 });
  await page.goto('/#/vacation');
  await page.getByRole('button', { name: 'Urlaub eintragen' }).click();
  const end = page.getByLabel('Ende Datum');
  await expect(end).toBeVisible();
  await settled(page);
  const [field, row] = [(await end.boundingBox())!, (await page.locator('.modal .field-row').first().boundingBox())!];
  expect(field.x + field.width).toBeLessThanOrEqual(row.x + row.width + 1);
});

test('Wand-iPad, Woche: Warnzeichen lässt die Uhrzeit in schmalen Terminen frei', async ({ page }) => {
  await adminApi('/test/reset');
  await seedEventToday('Zahnarzt', 20, 0, 60, ['m-1']);
  await seedEventToday('Schwimmen', 20, 30, 60, ['m-1']);
  await page.setViewportSize({ width: 1024, height: 748 });
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  await appFont(page);
  await expect(page.locator('.blk.clash')).toHaveCount(2);
  for (const title of ['Zahnarzt', 'Schwimmen']) {
    const gap = await page.locator('.blk.clash', { hasText: title }).evaluate((el) => {
      const time = document.createRange();
      time.selectNodeContents(el.querySelector('.bm')!.firstChild!);
      return el.querySelector('.clash-mark')!.getBoundingClientRect().left - time.getBoundingClientRect().right;
    });
    expect(gap, title).toBeGreaterThanOrEqual(0);
  }
});
