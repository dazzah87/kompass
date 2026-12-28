// Sterne mit Augenmaß: „Ohne Stern weiterführen“ je Aufgabe und Wochenziel statt Sternen (ältere Kinder).
import { test, expect, auth, IPAD, freshData } from './helpers.ts';
import type { Page } from '@playwright/test';

freshData();

/** Erstes Kind mit „Mein Tag“ an der Aufgaben-Tafel: Spalte und Name */
async function firstKid(page: Page) {
  await page.goto('/#/chores');
  const col = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
  const label = await col.getByRole('button', { name: 'Mein Tag' }).getAttribute('aria-label');
  return { col, name: label!.replace('Mein Tag – ', '') };
}

const starsOf = (page: Page, name: string) =>
  page.evaluate(async (n) => {
    const ms = (await fetch('/api/members').then((r) => r.json())) as { id: string; name: string }[];
    const id = ms.find((m) => m.name === n)!.id;
    const s = (await fetch('/api/todos/stars').then((r) => r.json())) as Record<string, { week: number; total: number }>;
    return s[id]!;
  }, name);

test.describe('Sterne mit Augenmaß', () => {
  test.use({ storageState: auth('admin') });

  test('Wochenziel: in Einstellungen → Kinder einschalten, „Mein Tag“ zeigt nur das eigene Ziel', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { name } = await firstKid(page);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Kinder' }).click();
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Wochenziel$/ }) });
    await card.getByRole('switch', { name: `Wochenziel für ${name}` }).click();
    await expect(card.getByLabel(`Aufgaben je Woche für ${name}`)).toBeVisible();
    await card.getByLabel(`Taschengeld für ${name}`).fill('2,50');
    await card.getByLabel(`Aufgaben je Woche für ${name}`).click(); // verlassen = speichern
    await expect(card).toContainText('2,50 €, wenn das Ziel erreicht ist');
    await page.screenshot({ path: 'test-results/wochenziel-einstellung-ipad.png' });
    try {
      const { col } = await firstKid(page);
      await col.getByRole('button', { name: 'Mein Tag' }).click();
      const day = page.getByRole('dialog', { name: /Mein Tag/ });
      await expect(day.locator('.kid-goal')).toBeVisible();
      await expect(day.locator('.kid-goal')).toContainText('bis 2,50 €');
      await expect(day.locator('.kid-rank:not(.kid-goal)')).toHaveCount(0); // keine Stufen
      await expect(day.getByRole('button', { name: /Belohnungen/ })).toHaveCount(0);
      await expect(day.locator('.kid-stars')).toContainText('🎯');
      expect(await day.ariaSnapshot()).toMatch(/Wochenziel: Du hast/);
      const before = (await starsOf(page, name)).week;
      const label = (await day.locator('.kid-card:not(.done)').first().getAttribute('aria-label'))!;
      const open = day.getByRole('button', { name: label, exact: true });
      await open.click();
      await expect(day.locator('.kid-stars > span[aria-hidden]')).toHaveText(`🎯 ${before + 1}`); // zählt zum Ziel
      await expect(day.locator('.burst')).toHaveCount(0); // kein einzelner Stern
      await page.screenshot({ path: 'test-results/wochenziel-meintag-ipad.png' });
      await page.waitForTimeout(600); // Doppel-Tipp-Schutz (500 ms) abwarten
      await open.click(); // dieselbe Karte wieder öffnen
      await expect(day.locator('.kid-stars > span[aria-hidden]')).toHaveText(`🎯 ${before}`);
    } finally {
      await page.evaluate(() =>
        fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ todos: { weekGoals: {} } }),
        }),
      );
    }
  });

  test('Ohne Stern weiterführen: freiwilliger Schalter beim Bearbeiten, Abhaken gibt dann keinen Stern', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { col, name } = await firstKid(page);
    await col.getByRole('button', { name: 'Aufgabe' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Titel').fill('Hände waschen');
    const sw = dlg.getByRole('switch', { name: 'Ohne Stern weiterführen' });
    await expect(sw).toHaveAttribute('aria-checked', 'false'); // freiwillig: anfangs aus
    await sw.click();
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    const row = col.locator('.item', { hasText: 'Hände waschen' });
    await expect(row).toContainText('Ohne Stern');
    const before = await starsOf(page, name);
    await row.getByRole('button', { name: /“ erledigt$/ }).click();
    await expect(row).toHaveClass(/done/);
    expect(await starsOf(page, name)).toEqual(before);
    await page.evaluate(() =>
      fetch('/api/todos')
        .then((r) => r.json())
        .then((ts: { id: string; title: string }[]) =>
          Promise.all(ts.filter((t) => t.title === 'Hände waschen').map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' }))),
        ),
    );
  });

  test('Expedition: Weg zeigt das Stück bis zur nächsten Stufe; rechts blendet die Karte aus (es geht weiter)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { col } = await firstKid(page);
    await col.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await day.locator('.kid-card:not(.done)').first().click(); // ein Stern
    await expect(day.locator('.kid-stars > span[aria-hidden]')).not.toHaveText('⭐ 0');
    await day.locator('.kid-rank').click();
    const map = page.getByRole('dialog', { name: 'Meine Expedition' });
    const part = map.locator('.rank-way path[pathLength]');
    await expect(part).toHaveCount(1);
    const share = Number((await part.getAttribute('stroke-dasharray'))!.split(' ')[0]);
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(1);
    expect(await map.locator('.rank-map').evaluate((e) => getComputedStyle(e).webkitMaskImage || getComputedStyle(e).maskImage)).toContain(
      'gradient',
    );
    await page.screenshot({ path: 'test-results/expedition-weg-ipad.png' });
  });
});
