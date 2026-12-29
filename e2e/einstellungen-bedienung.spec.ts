// Einstellungen: Info-Zeichen, Aufklappen und Reiterwechsel – ruhig, weich, und ohne Bewegung bei „Bewegung reduzieren“.
import { test, expect, auth, IPAD, IPHONE, freshData } from './helpers.ts';
import type { Page } from '@playwright/test';

freshData();
test.use({ storageState: auth('admin') });

const openTab = async (page: Page, tab: string) => {
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: tab }).click();
};
/** Laufende Bewegungen im Inhalt der Einstellungen (Zeichen und Schalter zählen nicht) */
const running = (page: Page, sel: string) =>
  page.evaluate((s) => [...document.querySelectorAll(s)].flatMap((e) => e.getAnimations()).length, sel);

for (const [name, size] of [
  ['iPad', IPAD],
  ['iPhone', IPHONE],
] as const) {
  test(`Info-Zeichen klappt die Erklärung auf und wieder zu (${name})`, { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(size);
    await openTab(page, 'Funktionen');
    const info = page.getByRole('button', { name: 'Mehr zu Funktionen' });
    const text = page.locator('.info-text', { hasText: 'vier Wochen' });
    await expect(info).toHaveAttribute('aria-expanded', 'false');
    await expect(text).toHaveCount(0);
    await info.click();
    await expect(info).toHaveAttribute('aria-expanded', 'true');
    await expect(text).toBeVisible();
    await info.click();
    await expect(text).toHaveCount(0);
  });
}

test('Neuer Reiter beginnt oben, auch wenn der letzte gescrollt war', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await openTab(page, 'Funktionen');
  const pane = page.locator('.pane');
  await pane.evaluate((e) => (e.scrollTop = 400));
  expect(await pane.evaluate((e) => e.scrollTop)).toBeGreaterThan(100);
  await page.locator('.tab', { hasText: 'Anzeige' }).click();
  await expect.poll(() => pane.evaluate((e) => e.scrollTop)).toBe(0);
});

test('Aufklappen bewegt sich, bei „Bewegung reduzieren“ nicht', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await openTab(page, 'Funktionen');
  const tap = () => page.getByRole('button', { name: 'Mehr zu Funktionen' }).evaluate((b: HTMLElement) => b.click());
  await tap();
  expect(await running(page, '.reveal')).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.locator('.info-text')).toHaveCount(0);
  await tap();
  await expect(page.locator('.info-text')).toBeVisible();
  expect(await running(page, '.reveal, .pane-in')).toBe(0);
});

test('Passwort: Formular erst nach „Ändern“, „Abbrechen“ räumt es wieder weg', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await openTab(page, 'Konto');
  const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Passwort$/ }) });
  const field = card.getByLabel('Aktuelles Passwort');
  await expect(field).toHaveCount(0);
  await card.getByRole('button', { name: 'Ändern' }).click();
  await field.fill('falsch-falsch-1');
  await card.getByLabel(/Neues Passwort/).fill('ganz-neues-passwort-1');
  await card.getByRole('button', { name: 'Passwort speichern' }).click();
  await expect(card.locator('.note.err')).toBeVisible();
  await card.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(field).toHaveCount(0);
  await expect(card.locator('.note')).toHaveCount(0);
});
