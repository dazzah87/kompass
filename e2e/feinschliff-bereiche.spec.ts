// Feinschliff nach der Design-Kritik aller Bereiche (Dez. 2026): Speichern erreichbar, Listen springen nicht, Tage tippgroß.
import { test, expect, auth, IPAD, IPHONE, adminApi, chooseView, freshData, midweek, seedEventToday, settled } from './helpers.ts';
import { now } from './clock.ts';

freshData();

test.describe('Feinschliff aller Bereiche', () => {
  test.use({ storageState: auth('admin') });

  for (const [name, size] of [
    ['iPhone', IPHONE],
    ['Wand-iPad', { width: 1024, height: 748 }],
  ] as const)
    test(`Termin bearbeiten (${name}): „Speichern“ ist auch bei offenem „Mehr“ sofort zu sehen`, { tag: '@safari' }, async ({ page }) => {
      await page.setViewportSize(size);
      const d = now();
      const at = (h: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, h).toISOString();
      await adminApi('/events', {
        title: 'Training',
        start: at(15),
        end: at(16),
        allDay: false,
        memberIds: ['m-3'],
        location: 'Sportplatz',
      });
      await page.goto('/#/calendar');
      await page.getByText('Training').first().click();
      const dlg = page.getByRole('dialog', { name: 'Termin bearbeiten' });
      await expect(dlg.getByRole('button', { name: /^Mehr/ })).toHaveAttribute('aria-expanded', 'true');
      await settled(page);
      await expect(dlg.getByRole('button', { name: 'Speichern' })).toBeInViewport({ ratio: 1 });
      // ganz unten: Löschen ist da und liegt nicht unter der festen Zeile
      await dlg.evaluate((e) => e.scrollTo(0, e.scrollHeight));
      await expect(dlg.getByRole('button', { name: 'Löschen' })).toBeInViewport({ ratio: 1 });
      await expect(dlg.getByRole('button', { name: 'Speichern' })).toBeInViewport({ ratio: 1 });
    });

  test('Schule am iPhone: selbst gescrollt bleibt die Liste stehen, auch wenn die Minute umspringt', async ({ page }) => {
    await page.clock.install({ time: midweek() });
    await page.setViewportSize({ width: 390, height: 480 });
    await page.goto('/#/school');
    const list = page.locator('.agenda');
    await expect.poll(() => list.evaluate((e) => e.scrollTop)).toBeGreaterThan(0); // öffnet bei heute
    await list.evaluate((e) => e.scrollTo(0, 0));
    await page.clock.runFor(125_000);
    expect(await list.evaluate((e) => e.scrollTop)).toBe(0);
  });

  test('Vorfreude am iPhone: Monate untereinander, Tage tippgroß', async ({ page }) => {
    await adminApi('/settings', { features: { vacation: true } }, 'PUT');
    await page.setViewportSize(IPHONE);
    await page.goto('/#/vacation');
    const box = (await page.locator('.yd[data-day]').first().boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });

  test('Monat am iPad: heute weicht zuerst, was vorbei ist', async ({ page }) => {
    const t = midweek();
    t.setDate(t.getDate() + 3); // ein Tag ohne die vielen Beispiel-Termine
    await page.clock.setFixedTime(new Date(t.setHours(14, 20)));
    const day = (h: number) => new Date(t.getFullYear(), t.getMonth(), t.getDate(), h).toISOString();
    for (const h of [7, 8, 9, 10, 11, 16, 17])
      await adminApi('/events', { title: `Uhr ${h}`, start: day(h), end: day(h + 1), allDay: false, memberIds: [] });
    await page.setViewportSize({ width: 1024, height: 748 });
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const cell = page.locator('.mcell.today');
    await expect(cell.locator('.mmore')).toBeVisible();
    await expect(cell.locator('.mchip', { hasText: 'Uhr 16' })).toBeVisible();
    await expect(cell.locator('.mchip', { hasText: /Uhr (7|8|9|10|11)$/ })).toHaveCount(0);
  });

  test('Stundenplan: A/B-Wochen aus und wieder an behält die B-Woche', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    const ab = page.getByRole('switch', { name: 'A/B-Wochen' });
    const weekB = page.getByRole('radiogroup', { name: 'Woche bearbeiten' }).getByRole('radio', { name: 'B-Woche' });
    const cell = page.getByLabel('Montag, 1. Stunde', { exact: true });
    await ab.click();
    await weekB.click();
    await cell.fill('Kunst');
    await ab.click();
    await ab.click();
    await weekB.click();
    await expect(cell).toHaveValue('Kunst');
  });

  test('Woche: kurzer Termin mit zwei Personen zeigt keine angeschnittenen Gesichter', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seedEventToday('Kurztermin', 10, 0, 45, ['m-1', 'm-3']);
    await page.goto('/#/calendar');
    const blk = page.locator('.blk', { hasText: 'Kurztermin' });
    await expect(blk).toBeVisible();
    expect(await blk.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  });
});
