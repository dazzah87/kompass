// Barrierefreiheit: Tippflächen mind. 44 px, Felder mit verknüpfter Beschriftung, sichtbarer Fokus,
// Fenster als natives <dialog> (Hintergrund unerreichbar, Escape schließt, Fokus kehrt zurück).
import { tooSmall } from './a11y.ts';
import { auth, chooseView, erweitert, expect, freshData, IPAD, IPHONE, test } from './helpers.ts';

freshData();

test.describe('Barrierefreiheit', () => {
  test.use({ storageState: auth('admin') });

  for (const [name, vp] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`Tippflächen mind. 44 px (${name}): Kalender, Aufgaben, Listen, Einstellungen`, async ({ page }) => {
      await erweitert(page);
      await page.setViewportSize(vp);
      await page.emulateMedia({ reducedMotion: 'reduce' }); // sonst misst man mitten im Zoom-Übergang (verkleinert)
      await page.goto('/#/calendar');
      for (const v of ['Woche', 'Tag']) {
        await chooseView(page, v);
        expect(await tooSmall(page), `Kalender ${v}`).toEqual([]);
      }
      await page.goto('/#/start');
      await expect(page.locator('.st-tile, .bd-clock').first()).toBeVisible();
      expect(await tooSmall(page), 'Startseite').toEqual([]);
      for (const v of ['chores', 'lists']) {
        await page.goto(`/#/${v}`);
        await expect(page.locator('.card').first()).toBeVisible();
        expect(await tooSmall(page), v).toEqual([]);
      }
      await page.goto('/#/settings');
      for (const tab of ['Anzeige', 'Aufgaben', 'Familie', 'Funktionen', 'Kalender', 'Kinder', 'Konto', 'Verwaltung']) {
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
    const pw = page.locator('.card', { has: page.locator('h2', { hasText: /^Passwort$/ }) });
    await pw.getByRole('button', { name: 'Ändern' }).click();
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
    const ring = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement!);
      return [s.outlineStyle, s.outlineWidth];
    });
    expect(ring).toEqual(['solid', '3px']);
  });

  test('Fokusring in der Leiste in Messing, auch im hellen Design (Audit F1)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.hdr-ctrl')).toBeVisible();
    await page.keyboard.press('Tab'); // Tastatur benutzt ⇒ :focus-visible gilt auch für den nächsten Fokus
    await page.locator('.side .nav-btn').first().focus();
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
      }, theme);
      const color = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineColor);
      expect(color, theme).toBe('rgb(212, 166, 74)');
    }
    // Gegenprobe: außerhalb der Leiste bleibt der Ring in --primary
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'light';
    });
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
      expect(
        await page.evaluate(() => {
          const a = document.activeElement;
          return !a || a === document.body || Boolean(a.closest('dialog'));
        }),
      ).toBe(true);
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
