// Stundenplan: eigener Punkt in der Leiste, Pläne je Kind.
import { test, expect, auth, IPAD, IPHONE, freshData, adminApi, midweek } from './helpers.ts';
import { now } from './clock.ts';

freshData();

test.describe('Stundenplan', () => {
  test.use({ storageState: auth('admin') });

  test('Stundenplan als eigener Punkt in der Leiste, direkt unter Kalender', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    const nav = (await page.locator('.nav-btn:visible').allInnerTexts()).map((t) => t.trim());
    expect(nav.slice(0, 5)).toEqual(['Start', 'Kalender', 'Schule', 'Aufgaben', 'Listen']);
    await expect(page.getByLabel('Ansicht', { exact: true })).toBeVisible();
    await page.locator('.nav-btn', { hasText: 'Schule' }).click();
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toBeVisible();
    await expect(page).toHaveURL(/#\/school$/);
    await expect(page.getByLabel('Ansicht', { exact: true })).toHaveCount(0); // Stundenplan blaettert nur wochenweise
  });

  test('nur heute in der Farbe des Kindes, die laufende Stunde hervorgehoben', { tag: '@safari' }, async ({ page }) => {
    await page.clock.setSystemTime(new Date(midweek().setHours(8, 10))); // 1. Stunde: 8:00–8:45
    for (const size of [IPAD, IPHONE]) {
      await page.setViewportSize(size);
      await page.goto('/#/school');
      await expect(page.locator('.tt-cell.now')).toHaveCount(1);
      await expect(page.locator('.tt-cell.now')).toHaveAttribute('aria-current', 'time');
      expect(await page.locator('.tt-cell.today').evaluate((e) => getComputedStyle(e, '::after').backgroundColor)).toMatch(
        /^oklch\(0\.585 0\.16 88\.8/,
      ); // Nutzer 3: Vanille, als kräftiger Streifen (--crs)
      expect(await page.locator('.tt-cell:not(.today)').count()).toBeGreaterThan(0);
    }
  });

  test('Stundenplan lässt sich unter Funktionen abschalten: weg aus Leiste und Einstellungen, Plan bleibt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    const sw = page.getByRole('switch', { name: 'Schule' });
    await expect(sw).toBeChecked();
    await sw.click();
    await expect(sw).not.toBeChecked();
    try {
      await expect(page.locator('.nav-btn:visible', { hasText: 'Schule' })).toHaveCount(0);
      await page.locator('.tab', { hasText: 'Kinder' }).click();
      await expect(page.locator('.card h2', { hasText: 'Stundenplan' })).toHaveCount(0);
      await page.goto('/#/school'); // alter Link landet im Kalender
      await expect(page).toHaveURL(/#\/calendar$/);
    } finally {
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Funktionen' }).click();
      await page.getByRole('switch', { name: 'Schule' }).click();
    }
    await expect(page.locator('.nav-btn:visible', { hasText: 'Schule' })).toHaveCount(1);
    await page.goto('/#/school');
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible(); // Plan war nur ausgeblendet
  });

  test('Stundenplan: kein „Weiteres Kind“; neuen Plan legt man bei der Person an', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Weiteres Kind|anlegen/ })).toHaveCount(0);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 3/ }).click();
    await expect(page.getByRole('link', { name: 'Stundenplan ansehen' })).toBeVisible();
    await page.getByRole('button', { name: /Nutzer 1/ }).click();
    await page.getByRole('link', { name: 'Stundenplan anlegen' }).click();
    await expect(page).toHaveURL(/#\/school$/);
    await expect(page.locator('.tt-name', { hasText: 'Stundenplan von Nutzer 1' })).toBeVisible();
  });

  test('Stundenplan: „Neuer Plan ab …“ verlangt ein Datum', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await page.getByRole('button', { name: /Neuer Plan ab/ }).click();
    await expect(page.locator('.tt-name', { hasText: 'Neuer Stundenplan von Nutzer 3' })).toBeVisible();
    await expect(page.locator('.tt-cell.edit input').first()).toHaveValue('Mathe'); // Kopie des aktuellen Plans
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.note.err')).toHaveText(/ab wann/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
  });

  test('A/B-Wochen: B-Woche bearbeiten, „Diese Woche ist A“; Anzeige wechselt mit der Woche', async ({ page }) => {
    await page.clock.setSystemTime(midweek()); // diese Schulwoche – am Wochenende zeigt „Schule“ die nächste
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByRole('switch', { name: 'A/B-Wochen' }).click();
    await page.getByRole('radiogroup', { name: 'Woche bearbeiten' }).getByRole('radio', { name: 'B-Woche' }).click();
    await page.getByLabel('Montag, 1. Stunde', { exact: true }).fill('Kunst');
    await page.getByRole('radiogroup', { name: 'Diese Woche ist' }).getByRole('radio', { name: 'A-Woche' }).click();
    await page.screenshot({ path: 'test-results/ab-editor-ipad.png' });
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.tt-week')).toHaveText('A-Woche');
    await expect(page.locator('.tt-cell', { hasText: 'Kunst' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Weiter', exact: true }).click();
    await expect(page.locator('.tt-week')).toHaveText('B-Woche');
    await expect(page.locator('.tt-cell', { hasText: 'Kunst' }).first()).toBeVisible();
    await page.screenshot({ path: 'test-results/ab-view-ipad.png' });
  });

  test('„Schulfrei“ am Ganztags-Termin: Schalter nur bei ganztägig, Stundenplan zeigt den Tag als frei', async ({ page }) => {
    await page.clock.setSystemTime(midweek()); // diese Schulwoche – am Wochenende zeigt „Schule“ die nächste
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
    const dlg = page.getByRole('dialog', { name: 'Neuer Termin' });
    await dlg.getByLabel('Titel').fill('Krank');
    await dlg
      .getByRole('group', { name: 'Für wen?' })
      .getByRole('button', { name: /Nutzer 3/ })
      .click();
    await dlg.getByRole('button', { name: /Wiederholen, (Erinnerung, )?Ort, Notiz/ }).click();
    await expect(dlg.getByRole('switch', { name: 'Schulfrei' })).toHaveCount(0); // mit Uhrzeit: kein Schalter
    await dlg.getByRole('switch', { name: 'Ganztägig' }).click();
    // Montag dieser Woche bis Freitag – egal an welchem Wochentag der Test läuft, die angezeigte Schulwoche ist frei
    const d = now();
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    const key = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    await dlg.getByLabel('Datum', { exact: true }).fill(key(mon));
    await dlg.getByLabel('Ende Datum').fill(key(new Date(+mon + 4 * 86400_000)));
    const sw = dlg.getByRole('switch', { name: 'Schulfrei' });
    await sw.click();
    await expect(sw).toBeChecked();
    await expect(dlg.locator('.more-toggle')).toContainText('Schulfrei');
    await page.screenshot({ path: 'test-results/schulfrei-formular-ipad.png' });
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await expect(dlg).toHaveCount(0);
    try {
      await page.goto('/#/school');
      // Feiertage dieser Woche (z. B. 1. Weihnachtstag) bleiben als Feiertag stehen – frei sind trotzdem alle fünf Tage
      await expect(page.locator('.tt-free')).toHaveCount(5);
      await expect(page.locator('.tt-free', { hasText: 'Krank' }).first()).toBeVisible();
      await expect(page.locator('.tt-cell', { hasText: 'Mathe' })).toHaveCount(0);
      await page.screenshot({ path: 'test-results/schulfrei-stundenplan-ipad.png' });
      await page.setViewportSize(IPHONE);
      await expect(page.getByText('Krank').first()).toBeVisible();
      await page.screenshot({ path: 'test-results/schulfrei-stundenplan-iphone.png' });
    } finally {
      const all = (await adminApi(
        `/events?from=${new Date(+mon - 86400_000).toISOString()}&to=${new Date(+mon + 8 * 86400_000).toISOString()}`,
        undefined,
        'GET',
      )) as { id: string; title: string }[];
      for (const e of all.filter((x) => x.title === 'Krank')) await adminApi(`/events/${e.id}`, undefined, 'DELETE');
    }
    await page.goto('/#/school');
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
  });
});
