// Bildvergleich (freiwillig, nicht Teil der Prüfungen): zentrale Ansichten werden mit gespeicherten Referenzbildern
// verglichen – verrutschte Layouts, abgeschnittene Texte oder falsche Farben fallen so auf. Start: npm run e2e:bildvergleich
// Feste Uhrzeit (Mi 13.03.2030, 10:30) und eigene Termine in dieser Woche ⇒ jedes Bild ist jedes Mal gleich.
// Referenzbilder erneuern (nach gewollten Änderungen): npm run e2e:bilder
import { adminApi, chooseView, expect, freshData, IPAD, IPHONE, test, auth } from './helpers.ts';

freshData();

const NOW = new Date('2030-03-13T10:30:00');
const at = (day: number, h: number, m = 0) => new Date(2030, 2, day, h, m).toISOString();
const ev = (title: string, start: string, end: string, memberIds: string[], allDay = false) => ({ title, start, end, allDay, memberIds });

test.beforeAll(async () => {
  for (const e of [
    ev('Zahnarzt', at(11, 8), at(11, 9, 30), ['m-1']),
    ev('Fußball', at(11, 15), at(11, 16), ['m-3']),
    ev('Projekt-Workshop', at(12, 9), at(12, 12), ['m-2']),
    ev('Elternabend', at(13, 10), at(13, 11), ['m-1', 'm-2']),
    ev('Telefonat', at(13, 10, 15), at(13, 10, 45), ['m-2']),
    ev('Ausflug', at(14, 14), at(14, 20), ['m-3']),
    ev('Training', at(14, 16, 45), at(14, 18, 15), ['m-3']),
    ev('Brückentag', '2030-03-15', '2030-03-16', [], true),
    ev('Wochenende am See', '2030-03-16', '2030-03-18', ['m-1', 'm-2', 'm-3'], true),
  ])
    await adminApi('/events', e);
  for (const [title, memberId] of [
    ['Zähne putzen', 'm-3'],
    ['Müll rausbringen', 'm-1'],
    ['Wäsche waschen', 'm-2'],
  ] as const) {
    await adminApi('/todos', { title, list: 'chores', memberId, repeat: 'daily' });
  }
});

test.describe('Bildvergleich', () => {
  // Referenzbilder gibt es nur für Linux (GitHub Actions bzw. vorinstalliertes Chromium) –
  // auf dem Mac glättet der Browser Schrift anders, der Vergleich würde fälschlich anschlagen
  test.skip(process.platform !== 'linux', 'Bildvergleich nur unter Linux (Referenzbilder aus GitHub Actions)');
  test.use({ storageState: auth('admin') });
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(NOW);
  });

  // Kleine Abweichungen (Kantenglättung je Chromium-Version) erlaubt, verrutschte Bereiche nicht
  const same = { maxDiffPixelRatio: 0.001, animations: 'disabled' as const };
  // Erst vergleichen, wenn die Schrift (Nunito) geladen ist – sonst wackelt das Bild je nach Ladezeit (Ersatzschrift)
  const fontsReady = (page: import('@playwright/test').Page) =>
    page.evaluate(async () => {
      await document.fonts.ready;
    });

  test('Woche am iPad', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.blk', { hasText: 'Training' })).toBeVisible();
    await fontsReady(page);
    await expect(page).toHaveScreenshot('woche-ipad.png', same);
  });

  test('Monat am iPad', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    await expect(page.locator('.mbar', { hasText: 'Wochenende am See' }).first()).toBeVisible();
    // Beide Termine am 13. passen in die Kachel – auch direkt nach dem Zoom-Übergang Woche → Monat (kein falsches „+1“)
    await expect(page.locator('.mchip', { hasText: 'Telefonat' })).toBeVisible();
    await fontsReady(page);
    await expect(page).toHaveScreenshot('monat-ipad.png', same);
  });

  test('Tagesliste am iPhone', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await expect(page.getByText('Elternabend').first()).toBeVisible();
    await fontsReady(page);
    await expect(page).toHaveScreenshot('liste-iphone.png', same);
  });

  test('Aufgaben am iPad und iPhone', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    await expect(page.getByText('Zähne putzen')).toBeVisible();
    await fontsReady(page);
    await expect(page).toHaveScreenshot('aufgaben-ipad.png', same);
    await page.setViewportSize(IPHONE);
    await fontsReady(page);
    await expect(page).toHaveScreenshot('aufgaben-iphone.png', same);
  });

  test('Einstellungen am iPad', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await expect(page.locator('.tab.on')).toHaveText(/Anzeige/);
    // Versionsstand ändert sich mit jedem Commit ⇒ abdecken
    await fontsReady(page);
    await expect(page).toHaveScreenshot('einstellungen-ipad.png', {
      ...same,
      mask: [page.locator('.version-info, [data-testid="version"]')],
    });
  });
});
