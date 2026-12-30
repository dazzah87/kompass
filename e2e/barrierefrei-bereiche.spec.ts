// Barrierefreiheit über alle Bereiche: jedes Bedienelement hat einen Namen (VoiceOver), Tippflächen mind. 44 px –
// auch Stundenplan, Urlaub, Nummern und „Mein Tag“. Fenster: modal, Escape schließt, Fokus kehrt zum Knopf zurück.
import type { Locator, Page } from '@playwright/test';
import { nameless, tooSmall, unspoken } from './a11y.ts';
import { adminApi, auth, chooseView, erweitert, expect, freshData, IPAD, IPHONE, test, settled, WEATHER } from './helpers.ts';

freshData();

/** Bereich → woran man erkennt, dass er fertig gezeichnet ist */
const AREAS = {
  start: '.st-tile, .bd-clock',
  calendar: '.hdr-ctrl',
  school: '.tt-cell',
  chores: '.card',
  lists: '.card',
  vacation: '.ym',
  contacts: '.ct-row',
  settings: '.pane .card',
};

test.describe('Barrierefreiheit in allen Bereichen', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => {
    await adminApi('/settings', { features: { vacation: true, contacts: true, school: true } }, 'PUT');
    await adminApi('/events', {
      title: 'Urlaub Ostsee',
      start: '2027-07-12',
      end: '2027-07-25',
      allDay: true,
      memberIds: [],
      vacation: true,
    });
    await adminApi('/contacts', { name: 'Kinderarzt', phone: '030 123456' });
  });

  test('Prüfung erkennt Knöpfe und Felder ohne Namen (Gegenprobe)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.hdr-ctrl')).toBeVisible();
    expect(await nameless(page)).toEqual([]);
    await page.evaluate(() => {
      const b = document.createElement('button');
      b.innerHTML = '<svg width="20" height="20"></svg>';
      document.body.append(b, document.createElement('input'));
    });
    expect(await nameless(page)).toEqual(['- button', '- textbox']);
  });

  for (const [name, vp] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`jeder Knopf mit Namen, Tippflächen mind. 44 px (${name}): alle Bereiche`, async ({ page }) => {
      await erweitert(page);
      await page.setViewportSize(vp);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const [area, ready] of Object.entries(AREAS)) {
        await page.goto(`/#/${area}`);
        await expect(page.locator(ready).first()).toBeVisible();
        expect(await nameless(page), area).toEqual([]);
        if (area !== 'calendar' && area !== 'settings') expect(await tooSmall(page), area).toEqual([]); // beides prüft barrierefrei.spec.ts
      }
      await page.goto('/#/calendar');
      for (const v of ['Woche', 'Tag', 'Monat']) {
        await chooseView(page, v);
        expect(await nameless(page), `Kalender ${v}`).toEqual([]);
      }
      await page.goto('/#/settings');
      for (const tab of await page.locator('.settings .tab').allInnerTexts()) {
        await page.locator('.settings .tab', { hasText: tab.trim() }).first().click();
        await expect(page.locator('.pane .card').first()).toBeVisible();
        expect(await nameless(page), `Einstellungen ${tab.trim()}`).toEqual([]);
      }
      // Stundenplan bearbeiten: jedes Stundenfeld mit Tag und Stunde
      await page.goto('/#/school');
      await page.getByRole('button', { name: 'Bearbeiten' }).click();
      await expect(page.locator('.tt-cell.edit input').first()).toBeVisible();
      expect(await nameless(page), 'Stundenplan bearbeiten').toEqual([]);
      expect(await tooSmall(page), 'Stundenplan bearbeiten').toEqual([]);
    });
  }

  for (const [name, vp] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const)
    test(`Knöpfe sagen, was sie zeigen (${name}): Wetter, Zeitraum, Aufgaben, Player`, async ({ page }) => {
      await adminApi('/settings', { features: { weather: true, home: true } }, 'PUT');
      await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
      await page.setViewportSize(vp);
      for (const [area, ready] of Object.entries({ ...AREAS, home: '.home' })) {
        await page.goto(`/#/${area}`);
        await expect(page.locator(ready).first()).toBeVisible();
        await expect(page.locator('.wx-chip, .bd-wx').first()).toBeVisible();
        expect(await unspoken(page), area).toEqual([]);
      }
      // Gegenprobe: ein Name, der die Temperatur verschweigt, fällt auf
      await page.locator('.wx-chip').evaluate((el) => el.setAttribute('aria-label', 'Wetter'));
      expect(await unspoken(page)).toEqual(['„Wetter“ verschweigt: 3']);
    });

  /** Fenster öffnen, prüfen (modal, Namen, Tippflächen), mit Escape schließen: Fokus zurück zum Knopf */
  async function checkDialog(page: Page, opener: Locator, open: () => Promise<unknown>, label: string, back = opener) {
    await opener.focus();
    await open();
    const dlg = page.locator('dialog[open]').last();
    await expect(dlg).toBeVisible();
    await settled(page); // Einblenden abwarten (sonst misst man verkleinert)
    expect(await dlg.evaluate((d) => d.matches(':modal')), `${label}: modal`).toBe(true);
    expect(await nameless(page, 'dialog[open]'), label).toEqual([]);
    expect(await tooSmall(page), label).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(back, `${label}: Fokus zurück`).toBeFocused();
  }

  for (const [name, vp] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`Fenster: Termin, Aufgabe, Suche, Nummer, Urlaub, „Mein Tag“ (${name})`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/#/calendar');
      await expect(page.locator('.hdr-ctrl')).toBeVisible();
      const neu = page.getByRole('button', { name: 'Neu', exact: true });
      if (await neu.isVisible()) {
        await neu.click();
        const termin = page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' });
        await checkDialog(page, termin, () => termin.click(), 'Neuer Termin', neu); // Menü ist zu: zurück zu „Neu“
      }
      const search = page.getByRole('button', { name: 'Suche', exact: true });
      if (await search.isVisible()) await checkDialog(page, search, () => search.click(), 'Suche');

      await page.goto('/#/chores');
      const add = page.locator('.add-todo').first();
      await checkDialog(page, add, () => add.click(), 'Neue Aufgabe');
      const kid = page.getByRole('button', { name: /^Mein Tag – / }).first();
      await checkDialog(page, kid, () => kid.click(), 'Mein Tag');
      // „Mein Tag“ offen lassen: „Aufgabe dazunehmen“ ist ein Fenster im Fenster
      await kid.click();
      const more = page.getByRole('button', { name: 'Aufgabe dazunehmen' });
      if (await more.isVisible()) {
        await more.click();
        await expect(page.locator('dialog[open]')).toHaveCount(2);
        expect(await nameless(page, 'dialog[open]'), 'Aufgabe dazunehmen').toEqual([]);
        await page.keyboard.press('Escape');
        await expect(page.locator('dialog[open]')).toHaveCount(1);
        await expect(more).toBeFocused();
      }
      await page.keyboard.press('Escape');

      await page.goto('/#/contacts');
      const fab = page.getByRole('button', { name: 'Neu', exact: true });
      await checkDialog(
        page,
        fab,
        async () => {
          await fab.click();
          await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Lokales' }).click();
        },
        'Nummer eintragen',
      );

      await page.goto('/#/vacation');
      const vac = page.getByRole('button', { name: 'Urlaub eintragen', exact: true });
      await checkDialog(page, vac, () => vac.click(), 'Urlaub eintragen');
    });
  }
});
