// Leiste am iPad: Lasche am offenen Bereich, gleiche Farbregel in Hell und Dunkel, kompakte Ansicht nur mit Symbolen.
import type { Page } from '@playwright/test';
import { test, expect, auth, adminApi, forceTheme, freshData, IPAD, IPHONE } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

const btn = (page: Page, name: string) => page.locator('.side').getByRole('button', { name, exact: true });
/** Lasche und offener Punkt: oben/unten samt Kehlen, und ob sie bis zum Blatt reicht */
const tab = (page: Page) =>
  page.evaluate(() => {
    const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
    const [t, b, m] = [box('.nav-tab-shape'), box('.nav-btn.active'), box('.main')];
    // + 0: Safari misst einen Bruchteil unter null, gerundet wäre das -0 und für toEqual nicht 0
    return { above: Math.round(b.top - t.top), below: Math.round(t.bottom - b.bottom), gap: Math.round(m.left - t.right) + 0 };
  });
const colors = (page: Page, name: string) =>
  btn(page, name).evaluate((e) => {
    const css = (sel: string) => getComputedStyle(e.querySelector(sel)!);
    return [css(':scope > svg').color, css(':scope > .nav-label').color];
  });

test('Lasche liegt am offenen Bereich, reicht ans Blatt und zieht beim Wechsel mit', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(btn(page, 'Aufgaben')).toBeVisible();
  await expect.poll(() => tab(page)).toEqual({ above: 22, below: 22, gap: 0 });
  await btn(page, 'Listen').click();
  await expect(btn(page, 'Listen')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.side')).not.toHaveAttribute('data-moving'); // angekommen
  expect(await tab(page)).toEqual({ above: 22, below: 22, gap: 0 });
  // Einstellungen gehören zu keinem Bereich: keine Lasche
  await page.goto('/#/settings');
  await expect(page.locator('.nav-tab-shape')).toHaveAttribute('d', '');
  await expect(page.locator('.nav-tab-corners')).toHaveAttribute('d', /A22 22 0 0 0 96 22/); // Blattecke oben rund
});

test('Symbol und Name sitzen in ihrem Punkt, die Kopie für die Fahrt deckt genau', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(btn(page, 'Aufgaben')).toBeVisible();
  const [outside, off] = await page.locator('.side').evaluate((nav) => {
    nav.setAttribute('data-moving', '');
    const box = (e: Element, sel: string) => e.querySelector(sel)!.getBoundingClientRect();
    const all = [...nav.querySelectorAll('.nav-btn:not(.only-compact)')].map((b) => {
      const [r, icon, name] = [b.getBoundingClientRect(), box(b, ':scope > svg'), box(b, ':scope > .nav-label')];
      const [icon2, name2] = [box(b, '.nav-on > svg'), box(b, '.nav-on > .nav-label')];
      return [Math.max(r.top - icon.top, name.bottom - r.bottom), Math.max(Math.abs(icon.top - icon2.top), Math.abs(name.top - name2.top))];
    });
    nav.removeAttribute('data-moving');
    return [0, 1].map((i) => Math.max(...all.map((a) => a[i]!)));
  });
  expect(outside).toBeLessThanOrEqual(0);
  expect(off).toBeLessThanOrEqual(0.5);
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

test('„Bewegung reduzieren“: Lasche steht sofort am Ziel', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await expect(btn(page, 'Aufgaben')).toBeVisible();
  const moved = await page.evaluate(async () => {
    const nav = document.querySelector('.side')!;
    let seen = false;
    new MutationObserver(() => (seen ||= nav.hasAttribute('data-moving'))).observe(nav, { attributes: true });
    location.hash = '#/lists';
    await new Promise((r) => setTimeout(r, 300));
    return seen;
  });
  expect(moved).toBe(false);
  expect(await tab(page)).toEqual({ above: 22, below: 22, gap: 0 });
});

test('Symbol und Name am offenen Bereich: gleiche Farbe, hell wie dunkel die Schriftfarbe', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  for (const [theme, ink] of [
    ['light', 'rgb(23, 65, 74)'],
    ['dark', 'rgb(230, 238, 236)'],
  ] as const) {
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
  await expect.poll(() => tab(page)).toEqual({ above: 22, below: 22, gap: 0 });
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
  // Höhen sind hier Bruchteile von Pixeln: auf 1 px genau
  const sits = async () => {
    const t = await tab(page);
    return Math.abs(t.above - 22) <= 1 && Math.abs(t.below - 22) <= 1 && t.gap === 0;
  };
  // Punkte rücken, ohne dass sich die Leiste ändert (wie beim Sperren der Eltern-PIN, wenn „Neu“ verschwindet)
  await expect.poll(sits).toBe(true);
  const top = () => page.locator('.nav-btn.active:visible').evaluate((e: HTMLElement) => e.offsetTop);
  const before = await top();
  await page.addStyleTag({ content: '.side .side-tool { height: 160px }' });
  await expect.poll(top).not.toBe(before);
  await expect.poll(sits).toBe(true);
});
