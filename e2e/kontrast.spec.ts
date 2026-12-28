// Kontrast im echten Browser (WCAG 2.1 AA): jede sichtbare Schrift ≥ 4,5:1, große Schrift ≥ 3:1 – in allen Designs.
// Rechnet mit den Farben, die der Browser wirklich zeigt (Mischungen, Deckkraft, durchscheinende Hintergründe).
// Ergänzt die Rechnung über alle Personenfarben in src/styles/theme.test.ts.
import type { Page } from '@playwright/test';
import { adminApi, auth, chooseView, expect, forceTheme, freshData, IPAD, IPHONE, test } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

/** Schrift unter der Grenze: „Text – Verhältnis“ je Fundstelle (ausgeschaltete Knöpfe zählen nach WCAG nicht) */
function weakText(page: Page) {
  return page.evaluate(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    // Jede CSS-Farbe (auch oklch, color-mix) über die Leinwand in RGB umrechnen; Deckkraft getrennt lesen
    const rgba = (s: string): number[] => {
      const a = /\/\s*([\d.]+)(%?)\s*\)$/.exec(s) ?? /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/.exec(s);
      const alpha = s === 'transparent' ? 0 : a ? parseFloat(a[1]!) / (a[2] === '%' ? 100 : 1) : 1;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = s.replace(/\s*\/\s*[\d.]+%?\s*\)$/, ')');
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0]!, d[1]!, d[2]!, alpha];
    };
    const over = (top: number[], bottom: number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + bottom[i]! * (1 - top[3]!));
    const lin = (c: number) => {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const lum = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
    const background = (el: Element | null) => {
      const layers: number[][] = [];
      for (let e = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor);
        if (c[3]! > 0) {
          layers.push(c);
          if (c[3]! >= 0.999) break;
        }
      }
      return layers.reduceRight((acc, c) => over(c, acc), [255, 255, 255]);
    };
    const out: string[] = [];
    const seen = new Set<Element>();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (seen.has(el) || !n.textContent!.trim() || el.closest('[disabled], [aria-disabled="true"], [inert]')) continue;
      seen.add(el);
      // Nur Emoji (Gesichter, Symbole): bunte Bilder, die Schriftfarbe gilt für sie nicht
      if (/^(?:\p{Extended_Pictographic}|\u200d|\ufe0f|\s)+$/u.test(n.textContent!)) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden') continue;
      let opacity = 1;
      for (let e: Element | null = el; e; e = e.parentElement) opacity *= parseFloat(getComputedStyle(e).opacity);
      if (opacity < 0.05) continue;
      const bg = background(el);
      const fg = rgba(cs.color);
      fg[3]! *= opacity;
      const [a, b] = [lum(over(fg, bg)), lum(bg)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const px = parseFloat(cs.fontSize);
      const large = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5))
        out.push(`${n.textContent!.trim().slice(0, 30)} (${el.className || el.tagName}) – ${ratio.toFixed(2)}:1`);
    }
    return out;
  });
}

const setTheme = async (page: Page, theme: string) => {
  await page.evaluate((t) => {
    document.documentElement.dataset.theme = t;
  }, theme);
  await page.waitForTimeout(250); // Übergänge der Farben abwarten
};

for (const theme of ['light', 'dark']) {
  test(`iPad, Design ${theme}: Kalender, Aufgaben und Einstellungen gut lesbar`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(IPAD);
    await page.goto('/');
    for (const view of ['Tag', 'Woche', 'Monat']) {
      await chooseView(page, view);
      await setTheme(page, theme);
      expect(await weakText(page), `${view}`).toEqual([]);
    }
    for (const hash of ['start', 'chores', 'settings']) {
      await page.evaluate((h) => {
        location.hash = `#/${h}`;
      }, hash);
      await page.locator('.hdr-ctrl, h1, h2').first().waitFor();
      await setTheme(page, theme);
      expect(await weakText(page), hash).toEqual([]);
    }
    await page.getByRole('button', { name: 'Kinder', exact: true }).last().click();
    await setTheme(page, theme);
    expect(await weakText(page), 'Einstellungen → Kinder').toEqual([]);
  });
}

for (const theme of ['light', 'dark']) {
  test(`iPad, Design ${theme}: Lokales, „Neue Aufgabe“ und Platzhalter gut lesbar`, async ({ page }) => {
    await adminApi('/settings', { features: { contacts: true } }, 'PUT');
    for (const kind of ['emergency', 'doctor', 'school', 'office', 'other'])
      await adminApi('/contacts', { kind, name: `Eintrag ${kind}`, phone: '030 1234567' });
    await page.setViewportSize(IPAD);
    await page.goto('/#/contacts');
    await expect(page.locator('.ct-group')).not.toHaveCount(0);
    await setTheme(page, theme);
    expect(await weakText(page), 'Lokales').toEqual([]);
    await page.goto('/#/chores');
    await page.locator('.add-todo').first().click();
    const dlg = page.getByRole('dialog', { name: 'Neue Aufgabe' });
    await expect(dlg).toBeVisible();
    await setTheme(page, theme);
    expect(await weakText(page), 'Neue Aufgabe').toEqual([]);
    // Platzhalter wie gedämpfte Schrift statt Standardgrau des Browsers
    const [hint, muted] = await dlg
      .getByLabel('Titel')
      .evaluate((el) => [
        getComputedStyle(el, '::placeholder').color,
        getComputedStyle(document.querySelector('.modal .hint, .modal label') ?? el).color,
      ]);
    expect(hint).toBe(muted);
  });
}

test('iPhone, Design dunkel: Terminliste gut lesbar', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await page.goto('/');
  await page.locator('.hdr-ctrl').waitFor();
  await setTheme(page, 'dark');
  expect(await weakText(page)).toEqual([]);
});

test('Design dunkel: gewählte Ansicht (Tag/Woche/Monat) hebt sich deutlich ab (≥ 3:1)', async ({ page }) => {
  await forceTheme(page, 'dark');
  await page.setViewportSize(IPAD);
  await page.goto('/');
  await chooseView(page, 'Woche');
  const ratio = await page.evaluate(() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    const rgb = (s: string) => {
      ctx.fillStyle = s;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const lin = (c: number) => {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const lum = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
    const on = document.querySelector('.seg[role="tablist"] [aria-selected="true"]')!;
    const a = lum(rgb(getComputedStyle(on).backgroundColor)),
      b = lum(rgb(getComputedStyle(on.parentElement!).backgroundColor));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(3);
  await page.locator('.hdr-ctrl').screenshot({ path: 'test-results/ansicht-dunkel.png' });
});
