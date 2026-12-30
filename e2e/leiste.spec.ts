// Leiste am iPad: ruhiges Feld hinter dem offenen Bereich, gleiche Farbregel in Hell und Dunkel, kompakte Ansicht nur mit Symbolen.
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, forceTheme, freshData, IPAD, IPHONE } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

const btn = (page: Page, name: string) => page.locator('.side').getByRole('button', { name, exact: true });
/** Abstand des Feldes zum Punkt (oben, unten) und zur Leiste (links, rechts); null: kein Bereich offen */
const field = (page: Page) =>
  page.evaluate(() => {
    const on = document.querySelector('.nav-btn.active:not(.only-compact)');
    if (!on) return null;
    const [f, b, s] = [on.querySelector('.nav-field')!, on, document.querySelector('.side')!].map((e) => e.getBoundingClientRect());
    return [f!.top - b!.top, b!.bottom - f!.bottom, f!.left - s!.left, s!.right - f!.right].map(Math.round);
  });
const REST = [4, 4, 8, 8];
/** Weg des Feldes beim Wechsel zu „Listen“: Versatz im ersten Bild */
const firstShift = (page: Page) =>
  page.evaluate(async () => {
    location.hash = '#/lists';
    for (let i = 0; i < 120; i++) {
      await new Promise(requestAnimationFrame);
      const on = document.querySelector('.nav-btn[aria-current="page"]')!;
      if (on.textContent !== 'Listen') continue;
      return on.querySelector('.nav-field')!.getBoundingClientRect().top - on.getBoundingClientRect().top;
    }
    return NaN;
  });
const colors = (page: Page, name: string) =>
  btn(page, name).evaluate((e) => {
    const css = (sel: string) => getComputedStyle(e.querySelector(sel)!);
    return [css(':scope > svg').color, css(':scope > .nav-label').color];
  });

test('Ruhiges Feld liegt mittig hinter dem offenen Bereich und gleitet beim Wechsel mit', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(btn(page, 'Aufgaben')).toBeVisible();
  await expect.poll(() => field(page)).toEqual(REST);
  await expect(page.locator('.nav-field:visible')).toHaveCount(1);
  expect(await firstShift(page)).toBeLessThan(0); // kommt von oben, von „Aufgaben“
  await expect.poll(() => field(page)).toEqual(REST);
  // Einstellungen gehören zu keinem Bereich: kein Feld
  await page.goto('/#/settings');
  await expect(page.locator('.nav-field:visible')).toHaveCount(0);
});

test('Symbol und Name sitzen mittig in ihrem Punkt', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(btn(page, 'Aufgaben')).toBeVisible();
  const off = await page.locator('.side').evaluate((nav) =>
    [...nav.querySelectorAll('.nav-btn:not(.only-compact)')].map((b) => {
      const [r, icon, name] = [b, b.querySelector(':scope > svg')!, b.querySelector('.nav-label')!].map((e) => e.getBoundingClientRect());
      return Math.abs(icon!.top - r!.top - (r!.bottom - name!.bottom));
    }),
  );
  expect(Math.max(...off)).toBeLessThanOrEqual(4); // der Kompass ist 2 px größer als die anderen
});

test(
  'Nadel im Start-Symbol dreht sich zum offenen Bereich und bleibt in den Einstellungen stehen',
  { tag: '@safari' },
  async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/start');
    await expect(btn(page, 'Start')).toBeVisible();
    const angle = () =>
      page.locator('.nav-btn > svg .compass-needle').evaluate((e) => {
        const m = new DOMMatrix(getComputedStyle(e).transform);
        return (Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI) + 360) % 360;
      });
    // Start, Kalender, Schule, Aufgaben, Listen: fünf Richtungen, je 72 Grad
    await expect.poll(angle).toBe(0);
    for (const [name, deg] of [
      ['Kalender', 72],
      ['Listen', 288],
      ['Aufgaben', 216],
    ] as const) {
      await btn(page, name).click();
      await expect.poll(angle).toBe(deg);
    }
    await page.goto('/#/settings');
    await expect(page.locator('.nav-btn.active:not(.only-compact)')).toHaveCount(0);
    await expect.poll(angle).toBe(216);
    await btn(page, 'Start').click();
    await expect.poll(angle).toBe(0);
  },
);

test('„Bewegung reduzieren“: Feld steht sofort am Ziel', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(btn(page, 'Aufgaben')).toBeVisible();
  expect(Math.round(await firstShift(page))).toBe(4);
});

test('Symbol und Name am offenen Bereich: weiß, hell wie dunkel', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  const ink = 'rgb(255, 255, 255)';
  for (const theme of ['light', 'dark'] as const) {
    await forceTheme(page, theme);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect.poll(() => colors(page, 'Aufgaben')).toEqual([ink, ink]);
    expect(await colors(page, 'Listen')).toEqual(['rgb(211, 226, 226)', 'rgb(211, 226, 226)']);
  }
});

test('Kompakt: nur Symbole, Namen fürs Vorlesen, gut zu treffen; bleibt nach Neuladen', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Anzeige' }).click();
  const width = () => page.locator('.side').evaluate((e: HTMLElement) => e.offsetWidth);
  expect(await width()).toBe(96);
  await page.getByRole('radiogroup', { name: 'Leiste links' }).getByRole('radio', { name: 'Kompakt' }).click();
  await expect.poll(width).toBe(72);
  await page.goto('/#/chores');
  await page.reload();
  await expect(btn(page, 'Aufgaben')).toBeVisible();
  expect(await width()).toBe(72);
  await expect.poll(() => field(page)).toEqual(REST);
  for (const name of ['Start', 'Kalender', 'Aufgaben', 'Listen', 'Neu laden']) {
    const b = (await btn(page, name).boundingBox())!;
    expect(Math.min(b.width, b.height), name).toBeGreaterThanOrEqual(44);
    expect((await btn(page, name).locator('.nav-label').first().boundingBox())!.width, name).toBeLessThanOrEqual(1);
  }
  // iPhone: Leiste unten behält ihre Namen, die Einstellung fehlt dort
  await page.setViewportSize(IPHONE);
  expect((await btn(page, 'Aufgaben').locator('.nav-label').first().boundingBox())!.width).toBeGreaterThan(20);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Anzeige' }).click();
  await expect(page.locator('.card h2', { hasText: 'Startseite' })).toBeVisible();
  await expect(page.locator('.card h2', { hasText: 'Navigation' })).toHaveCount(0);
});

test('Wand-iPad mit allen Bereichen: alles passt ohne Scrollen, Namen ungekürzt', async ({ page }) => {
  await adminApi('/settings', { features: { vacation: true, contacts: true, home: true } }, 'PUT');
  await page.setViewportSize({ width: 1024, height: 748 });
  await page.goto('/#/home');
  await expect(page.locator('.side .nav-btn:visible')).toHaveCount(8);
  const side = await page.locator('.side').evaluate((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]);
  expect(side[0]).toBeLessThanOrEqual(0);
  const cut = await page
    .locator('.nav-btn:visible > .nav-label')
    .evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
  expect(cut).toEqual([]);
  // Punkte rücken, ohne dass sich die Leiste ändert (wie beim Sperren der Eltern-PIN, wenn „Neu“ verschwindet)
  await expect.poll(() => field(page)).toEqual(REST);
  const top = () => page.locator('.nav-btn.active:visible').evaluate((e: HTMLElement) => e.offsetTop);
  const before = await top();
  await page.addStyleTag({ content: '.side .side-tool { height: 160px }' });
  await expect.poll(top).not.toBe(before);
  await expect.poll(() => field(page)).toEqual(REST);
});
