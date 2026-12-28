// Bewegung und Bediengefühl: Drücken ist überall spürbar, Fenster und Meldungen kommen und gehen weich,
// „Bewegung reduzieren“ gilt immer, ein zweiter Finger stört das Wischen nicht.
import { test, expect, auth, IPAD, freshData, swipeLeft } from './helpers.ts';
import type { Locator, Page } from '@playwright/test';

freshData();
test.use({ storageState: auth('admin') });

/** Finger liegt auf dem Element: Größe (Breite im Vergleich zu vorher) und Deckkraft; losgelassen wird daneben, damit nichts auslöst */
async function pressed(page: Page, el: Locator) {
  const before = (await el.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(250); // Übergang (--dur-fast) zu Ende
  const res = { scale: (await el.boundingBox())!.width / before.width, opacity: await el.evaluate((e) => +getComputedStyle(e).opacity) };
  await page.mouse.move(before.x + before.width / 2, before.y + before.height + 200);
  await page.mouse.up();
  return res;
}

const addTodo = async (page: Page, title: string) => {
  await page.evaluate(
    (title) =>
      fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, list: 'chores', memberId: null, repeat: 'none' }),
      }),
    title,
  );
  await page.reload();
  const row = page.locator('.item', { hasText: title });
  await expect(row).toBeVisible();
  return row;
};

test('Drücken ist spürbar: Leiste, Umschalter und Termine geben nach', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  const nav = page.locator('.side .nav-btn', { hasText: 'Aufgaben' });
  await expect(nav).toBeVisible();
  expect((await pressed(page, nav)).scale).toBeCloseTo(0.95, 2);
  // Zeilen und Termine schrumpfen nicht, sie werden blasser
  const event = page.locator('.blk, .dn-card, .adbar').first();
  await expect(event).toBeVisible();
  const e = await pressed(page, event);
  expect(e.scale < 0.99 || e.opacity < 0.8).toBe(true);
});

test('„Bewegung reduzieren“: Drücken nur blasser, Fenster ohne Bewegung', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  const nav = page.locator('.side .nav-btn', { hasText: 'Aufgaben' });
  await expect(nav).toBeVisible();
  expect(await pressed(page, nav)).toEqual({ scale: 1, opacity: 0.7 });
  await page.getByRole('button', { name: 'Neu', exact: true }).click();
  await page.locator('.menu-item', { hasText: 'Termin' }).click();
  await expect(page.locator('.modal')).toBeVisible();
  expect(await page.locator('.modal').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
});

test('Fenster gleitet hoch, auch ohne @starting-style (Safari 16)', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  await page.getByRole('button', { name: 'Neu', exact: true }).click();
  await page.locator('.menu-item', { hasText: 'Termin' }).click();
  await expect(page.locator('.modal')).toBeVisible();
  expect(await page.locator('.modal').evaluate((e) => getComputedStyle(e).animationName)).toBe('modal-in');
});

test('Meldung blendet beim Schließen aus und ist dann weg', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  const row = await addTodo(page, 'Meldung-Probe');
  await swipeLeft(page, row);
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  // merkt sich, ob die Meldung vor dem Verschwinden ausgeblendet wurde
  await page.evaluate(() => {
    const w = window as unknown as { left: boolean };
    new MutationObserver(() => {
      if (document.querySelector('.toast.leaving')) w.left = true;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(toast).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { left?: boolean }).left)).toBe(true);
  await expect(row).toBeVisible();
});

test('Zweiter Finger beim Wischen: die Zeile bleibt beim ersten', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  const row = await addTodo(page, 'Finger-Probe');
  const b = (await row.boundingBox())!;
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.6, y, { steps: 4 });
  const shift = () => row.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
  const before = await shift();
  expect(before).toBeLessThan(-20);
  await row.evaluate((e) => {
    const second = { bubbles: true, pointerId: 77, isPrimary: false, clientX: 60, clientY: 60 };
    e.dispatchEvent(new PointerEvent('pointerdown', second));
    e.dispatchEvent(new PointerEvent('pointerup', second));
  });
  await page.waitForTimeout(300); // so lange liefe das Zurückgleiten
  expect(await shift()).toBe(before);
  await page.mouse.move(b.x + b.width * 0.8, y, { steps: 4 });
  await page.mouse.up();
  await expect(row).toBeVisible();
});
