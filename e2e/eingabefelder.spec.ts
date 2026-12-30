// Eingabefelder sind als Felder zu erkennen: Rand ≥ 3:1 gegen die Fläche, auf der sie stehen (WCAG 1.4.11), hell und dunkel.
import type { Page } from '@playwright/test';
import { adminApi, auth, erweitert, expect, forceTheme, freshData, IPAD, settled, test } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

/** Alle sichtbaren Felder mit Rand: wie viele, und welche zu schwach sind („Name – Verhältnis“) */
function borders(page: Page) {
  return page.evaluate(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    /** Farben übereinander malen (unterste zuerst), Helligkeit nach WCAG */
    const lum = (layers: string[]) => {
      ctx.clearRect(0, 0, 1, 1);
      for (const c of layers) {
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const weak: string[] = [];
    let count = 0;
    for (const el of document.querySelectorAll<HTMLElement>('input, select, textarea')) {
      const cs = getComputedStyle(el);
      if (!el.offsetWidth || cs.borderTopWidth === '0px' || el === document.activeElement) continue;
      count++;
      const behind: string[] = [];
      for (let e = el.parentElement; e; e = e.parentElement) {
        const paper = e.matches('.modal'); // das Fenster malt sein Blatt als Verlauf (Streifen oben), nicht als Farbe
        behind.unshift(paper ? getComputedStyle(e).getPropertyValue('--app') : getComputedStyle(e).backgroundColor);
      }
      const [a, b] = [lum([...behind, cs.borderTopColor]), lum(behind)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 3) weak.push(`${el.getAttribute('aria-label') ?? el.className} – ${ratio.toFixed(2)}:1`);
    }
    return { count, weak };
  });
}

const check = async (page: Page, where: string, atLeast: number) => {
  await settled(page);
  const { count, weak } = await borders(page);
  expect(count, `${where}: Felder gefunden`).toBeGreaterThanOrEqual(atLeast);
  expect(weak, where).toEqual([]);
};

for (const theme of ['light', 'dark'] as const) {
  test(`Design ${theme}: Ränder der Eingabefelder ≥ 3:1`, async ({ page }) => {
    test.setTimeout(60_000);
    await adminApi('/settings', { todos: { rewards: true } }, 'PUT');
    await adminApi('/rewards', { title: 'Eis essen', icon: '🍦', cost: 10 });
    await erweitert(page);
    await forceTheme(page, theme);
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.locator('.menu-item', { hasText: 'Termin' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByRole('button', { name: /^Mehr/ }).click();
    await check(page, 'Neuer Termin', 5);
    await dlg.screenshot({ path: `test-results/eingabefelder-${theme}.png` });
    await dlg.getByRole('button', { name: 'Abbrechen' }).click();
    await page.goto('/#/lists');
    await page.locator('.addbar input').first().waitFor();
    await check(page, 'Listen', 1);
    await page.goto('/#/settings');
    for (const tab of await page.locator('.settings .tab').allInnerTexts()) {
      await page.locator('.settings .tab', { hasText: tab.trim() }).first().click();
      await expect(page.locator('.pane .card').first()).toBeVisible();
      if (tab.trim() === 'Kinder') await page.locator('.reward-row input').first().waitFor();
      await check(page, `Einstellungen → ${tab.trim()}`, tab.trim() === 'Kinder' ? 3 : 0);
    }
    await page.goto('/#/school');
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.locator('.tt-time input').first().waitFor();
    await check(page, 'Stundenplan bearbeiten', 3);
  });
}
