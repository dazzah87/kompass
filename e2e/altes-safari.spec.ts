// Safari vor iPadOS 17 (z. B. altes iPad mit iPadOS 16): kein natives popover. Menüs müssen trotzdem aufgehen.
import { test, expect, auth, IPAD, freshData } from './helpers.ts';
import { now } from './clock.ts';

freshData();

const fake = () => {
  const days = [0, 1, 2, 3, 4, 5].map((i) => new Date(+now() + i * 864e5).toISOString().slice(0, 10));
  return {
    current: { temperature_2m: 7.2, apparent_temperature: 4, weather_code: 3, is_day: 1, wind_speed_10m: 12 },
    daily: {
      time: days,
      weather_code: days.map(() => 61),
      temperature_2m_max: days.map(() => 8),
      temperature_2m_min: days.map(() => 2),
      precipitation_probability_max: days.map(() => 40),
      sunrise: days.map((d) => `${d}T07:50`),
      sunset: days.map((d) => `${d}T16:20`),
    },
  };
};

test.describe('Altes Safari ohne popover', () => {
  test.use({ storageState: auth('admin') });

  test('Wetter klappt auf statt abzustürzen; Tippen daneben schließt', { tag: '@safari' }, async ({ page }) => {
    await page.addInitScript(() => {
      const p = HTMLElement.prototype as Partial<HTMLElement>;
      delete p.showPopover;
      delete p.hidePopover;
      delete p.togglePopover;
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    const sw = page.getByRole('switch', { name: 'Wetter anzeigen' });
    if (!(await sw.isChecked())) await sw.click();
    await expect(sw).toBeChecked();
    await page.unroute('https://api.open-meteo.com/**');
    await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: fake() }));
    await page.goto('/#/calendar');
    const chip = page.getByRole('button', { name: 'Wetter', exact: true });
    await chip.click();
    const pop = page.locator('.wx-pop');
    await expect(pop).toBeVisible();
    await expect(pop).toContainText('Bedeckt');
    await expect(page.getByText('Hier hat etwas nicht geklappt')).toHaveCount(0);
    // unter dem Knopf, ganz im Bild
    const c = (await chip.boundingBox())!,
      b = (await pop.boundingBox())!;
    expect(b.y).toBeGreaterThan(c.y + c.height);
    expect(b.x + b.width).toBeLessThanOrEqual(IPAD.width);
    await page.screenshot({ path: 'test-results/altes-safari-wetter-ipad.png' });
    // Tippen daneben schließt nur das Wetter – nicht auch noch „Neuer Termin“ in der freien Fläche darunter
    await page.mouse.click(300, 600);
    await expect(pop).toHaveCount(0);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    // nochmal auf den Knopf tippen schließt ebenfalls
    await chip.click();
    await expect(pop).toBeVisible();
    await chip.click();
    await expect(pop).toHaveCount(0);
  });
});

test.describe('Menü-Knöpfe mit natürlichem popover', () => {
  test.use({ storageState: auth('admin') });

  test('Nochmal auf den Knopf tippen klappt Wetter und „Neu“ wieder zu', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    const sw = page.getByRole('switch', { name: 'Wetter anzeigen' });
    if (!(await sw.isChecked())) await sw.click();
    await expect(sw).toBeChecked();
    await page.unroute('https://api.open-meteo.com/**');
    await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: fake() }));
    await page.goto('/#/calendar');
    const chip = page.getByRole('button', { name: 'Wetter', exact: true });
    const pop = page.locator('.wx-pop');
    for (let i = 0; i < 2; i++) {
      await chip.click();
      await expect(pop).toBeVisible();
      await expect(chip).toHaveAttribute('aria-expanded', 'true');
      await chip.click();
      await expect(pop).toHaveCount(0);
      await expect(chip).toHaveAttribute('aria-expanded', 'false');
    }
    // Tippen daneben: Wetter zu, sonst nichts; das nächste Tippen legt wieder einen Termin an
    await chip.click();
    await expect(pop).toBeVisible();
    await page.mouse.click(300, 600);
    await expect(pop).toHaveCount(0);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await page.mouse.click(300, 600);
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    const neu = page.getByLabel('Neu', { exact: true });
    const menu = page.getByRole('group', { name: 'Neu anlegen' });
    await neu.click();
    await expect(menu).toBeVisible();
    await neu.click();
    await expect(menu).toHaveCount(0);
  });
});
