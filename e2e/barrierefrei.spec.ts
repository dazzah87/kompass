// Barrierefreiheit: Tippflächen mind. 44 px, Felder mit verknüpfter Beschriftung, sichtbarer Fokus,
// Fenster als natives <dialog> (Hintergrund unerreichbar, Escape schließt, Fokus kehrt zurück).
import type { Page } from '@playwright/test';
import { auth, chooseView, erweitert, expect, freshData, IPAD, IPHONE, test } from './helpers.ts';

freshData();

/** Antippbares, das zu klein ist: 21 px über/unter/neben der Mitte trifft nichts davon – und auch kein anderes
 *  Bedienelement (dann wäre es eine Frage des Abstands). Termine im Raster/Monat sind so groß wie ihre Dauer: ausgenommen. */
function tooSmall(page: Page) {
  return page.evaluate(() => {
    const SEL = 'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="radio"], input:not([type="hidden"]), select, textarea';
    // .mday: Tageszahl im Monat ist der Knopf für VoiceOver/Tastatur – mit dem Finger ist die ganze Kachel antippbar
    const SKIP = '.blk, .mchip, .mbar, .adbar, .mcell, .mday, .crowd';
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(SEL)) {
      if (el.matches(SKIP) || el.closest('[inert]')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const centre = document.elementFromPoint(cx, cy);
      if (!centre || !(el === centre || el.contains(centre))) continue; // verdeckt oder außerhalb
      // nur in der Richtung prüfen, in der das Element selbst kleiner als 44 px ist
      const pts: [number, number][] = [
        ...(r.height < 44 ? [[cx, cy - 21], [cx, cy + 21]] as [number, number][] : []),
        ...(r.width < 44 ? [[cx - 21, cy], [cx + 21, cy]] as [number, number][] : []),
      ];
      // Rand eines Scrollbereichs (z. B. erste Zeile, ganz oben angeheftete Überschrift): dort schneidet der Browser ab
      let clip: Element | null = el.parentElement;
      while (clip && getComputedStyle(clip).overflowY === 'visible') clip = clip.parentElement;
      const c = clip?.getBoundingClientRect();
      const miss = pts.some(([x, y]) => {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
        if (c && (y < c.top || y > c.bottom || x < c.left || x > c.right)) return false;
        const hit = document.elementFromPoint(x, y);
        if (!hit || el === hit || el.contains(hit)) return false;
        if (hit.closest(SEL)) return false; // trifft ein anderes Bedienelement: Abstandsfrage, kein zu kleines Ziel
        (window as unknown as { lastMiss?: string }).lastMiss = hit.outerHTML.slice(0, 80);
        return true;
      });
      if (miss) out.push(`${el.tagName.toLowerCase()}.${String(el.className).trim().replace(/\s+/g, '.')} „${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 24)}“ ${Math.round(r.width)}×${Math.round(r.height)} trifft ${(window as unknown as { lastMiss?: string }).lastMiss}`);
    }
    return out;
  });
}

test.describe('Barrierefreiheit', () => {
  test.use({ storageState: auth('admin') });

  for (const [name, vp] of [['iPad', IPAD], ['iPhone', IPHONE]] as const) {
    test(`Tippflächen mind. 44 px (${name}): Kalender, Aufgaben, Listen, Einstellungen`, async ({ page }) => {
      await erweitert(page);
      await page.setViewportSize(vp);
      await page.emulateMedia({ reducedMotion: 'reduce' }); // sonst misst man mitten im Zoom-Übergang (verkleinert)
      await page.goto('/#/calendar');
      for (const v of ['Woche', 'Tag']) {
        await chooseView(page, v);
        expect(await tooSmall(page), `Kalender ${v}`).toEqual([]);
      }
      for (const v of ['chores', 'lists']) {
        await page.goto(`/#/${v}`);
        await expect(page.locator('.card').first()).toBeVisible();
        expect(await tooSmall(page), v).toEqual([]);
      }
      await page.goto('/#/settings');
      for (const tab of ['Allgemein', 'Anzeige', 'Aufgaben', 'Kalender', 'Kinder', 'Konto', 'Verwaltung']) {
        await page.locator('.tab', { hasText: tab }).click();
        await expect(page.locator('.pane .card').first()).toBeVisible();
        expect(await tooSmall(page), `Einstellungen ${tab}`).toEqual([]);
      }
    });
  }

  test('Felder haben verknüpfte Beschriftungen (VoiceOver liest den Namen)', async ({ page }) => {
    await erweitert(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    await expect(page.getByLabel('Aktuelles Passwort')).toHaveAttribute('type', 'password');
    await expect(page.getByLabel('Neues Passwort (min. 10 Zeichen)')).toBeVisible();
    // Antippen der Beschriftung setzt den Cursor ins Feld
    await page.getByText('Aktuelles Passwort', { exact: true }).click();
    await expect(page.getByLabel('Aktuelles Passwort')).toBeFocused();
    // Gruppen ohne einzelnes Feld haben einen Namen (Personenauswahl im Aufgaben-Fenster)
    await page.goto('/#/chores');
    await page.locator('.add-todo').first().click();
    await expect(page.getByRole('dialog').getByRole('group', { name: 'Für wen?' })).toBeVisible();
  });

  test('Fokus mit der Tastatur sichtbar (3 px Ring)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.hdr-ctrl')).toBeVisible();
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => { const s = getComputedStyle(document.activeElement!); return [s.outlineStyle, s.outlineWidth]; });
    expect(ring).toEqual(['solid', '3px']);
  });

  test('Fokusring in der Leiste in Messing, auch im hellen und im Holz-Design (Audit F1)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.hdr-ctrl')).toBeVisible();
    await page.keyboard.press('Tab'); // Tastatur benutzt ⇒ :focus-visible gilt auch für den nächsten Fokus
    await page.locator('.side .nav-btn').first().focus();
    for (const theme of ['light', 'wood', 'dark']) {
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      const color = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineColor);
      expect(color, theme).toBe('rgb(212, 166, 74)');
    }
    // Gegenprobe: außerhalb der Leiste bleibt der Ring in --pill
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    await page.locator('.hdr-ctrl button').first().focus();
    expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineColor)).toBe('rgb(23, 65, 74)');
  });

  test('Einstellungen: gewählter Reiter mit aria-current, Schalter im Aus-Zustand mit Rand (Audit F3, F4)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    const tabs = page.locator('.settings .tabs .tab');
    await expect(tabs.first()).toBeVisible();
    await expect(page.locator('.settings .tab[aria-current="page"]')).toHaveCount(1);
    await expect(page.locator('.settings .tab.on')).toHaveAttribute('aria-current', 'page');
    const other = page.locator('.settings .tab:not(.on)').first();
    const label = (await other.innerText()).trim();
    await other.click();
    await expect(page.locator('.settings .tab[aria-current="page"]')).toHaveText(label);
    const off = page.locator('.switch:not(.on)').first();
    await expect(off).toBeVisible();
    expect(await off.evaluate((e) => getComputedStyle(e).boxShadow)).toContain('inset');
    const on = page.locator('.switch.on').first();
    if (await on.count()) expect(await on.evaluate((e) => getComputedStyle(e).boxShadow)).toBe('none');
  });

  test('Fenster: Hintergrund unerreichbar, Tab bleibt im Fenster, Escape schließt, Fokus zurück zum Knopf', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const search = page.getByRole('button', { name: 'Suche', exact: true });
    await search.focus();
    await page.keyboard.press('Enter');
    const dlg = page.getByRole('dialog', { name: 'Suche' });
    await expect(dlg).toBeVisible();
    expect(await dlg.evaluate((d) => d.tagName === 'DIALOG' && d.matches(':modal'))).toBe(true);
    // Tab erreicht nur das Fenster (nach dem letzten Feld darf der Fokus in die Browserleiste – nie auf die Seite dahinter)
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => { const a = document.activeElement; return !a || a === document.body || Boolean(a.closest('dialog')); })).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await expect(search).toBeFocused();
  });

  test('„Rückgängig“ nach Löschen im Fenster bleibt antippbar (Meldung wandert aus dem geschlossenen Fenster)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    const input = page.locator('.addbar input').first();
    await input.fill('Barrierefrei-Test');
    await input.press('Enter');
    await page.locator('.item .txt', { hasText: 'Barrierefrei-Test' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.locator('.item .txt', { hasText: 'Barrierefrei-Test' })).toBeVisible();
  });
});
