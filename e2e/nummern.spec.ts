// Wichtige Nummern: direkt unter „Nummern“ pflegen (Eltern), Sprechzeiten + Adresse, eigene Symbole, kein Anruf-Knopf; Wand-iPad nur lesen.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, trackFetches, fetchCount } from './helpers.ts';

freshData();

test.describe('Nummern', () => {
  test.beforeAll(async () => { await adminApi('/settings', { features: { contacts: true } }, 'PUT'); });

  test.describe('Eltern', () => {
    test.use({ storageState: auth('admin') });

    test('eintragen mit Sprechzeiten + Adresse, Vorschläge mit eigenen Symbolen, ändern, löschen mit Rückgängig', async ({ page }) => {
      await trackFetches(page);
      await page.setViewportSize(IPAD);
      await page.goto('/#/contacts');
      await expect(page.getByText('Noch keine Nummern eingetragen.')).toBeVisible();
      await page.getByRole('button', { name: /Vorschlag übernehmen: Feuerwehr/ }).click();
      await page.getByRole('button', { name: /Vorschlag übernehmen: Polizei/ }).dblclick(); // Doppel-Tipp ⇒ trotzdem nur einmal
      await expect(page.locator('.contact-card', { hasText: 'Polizei' })).toHaveCount(1);
      expect(await fetchCount(page, /^POST \/api\/contacts$/), 'Doppel-Tipp: nur eine Anfrage (plus Feuerwehr)').toBe(2);
      expect((await adminApi('/contacts', undefined, 'GET') as { phone: string }[]).filter((c) => c.phone === '110')).toHaveLength(1);
      await expect(page.getByRole('button', { name: /Vorschlag übernehmen/ })).toHaveCount(1); // nur noch 116 117
      const fire = page.locator('.contact-card', { hasText: 'Feuerwehr' });
      const police = page.locator('.contact-card', { hasText: 'Polizei' });
      await expect(fire.locator('.contact-ico')).toHaveText('🚒');
      await expect(police.locator('.contact-ico')).toHaveText('🚓');

      await page.getByRole('button', { name: 'Nummer eintragen' }).click();
      const dlg = page.getByRole('dialog', { name: 'Nummer eintragen' });
      await dlg.getByLabel('Name').fill('Zahnärztin Dr. Muster');
      await dlg.getByLabel('Telefon').fill('030 123 456');
      await dlg.getByLabel('Sprechzeiten (optional)').fill('Mo–Fr 8–12 Uhr\nDi + Do 15–18 Uhr');
      await dlg.getByLabel('Adresse (optional)').fill('Musterstraße 1\n12345 Musterstadt');
      await expect(dlg.getByRole('radio', { name: /^Auto/ })).toContainText('🦷'); // automatisch aus dem Namen
      await dlg.getByRole('button', { name: 'Speichern' }).click();
      const card = page.locator('.contact-card', { hasText: 'Zahnärztin Dr. Muster' });
      await expect(card).toContainText('Di + Do 15–18 Uhr');
      await expect(card).toContainText('12345 Musterstadt');
      await expect(card.locator('.contact-ico')).toHaveText('🦷');
      await expect(page.getByRole('link', { name: /anrufen/ })).toHaveCount(0); // kein Anruf-Knopf
      await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
      await page.screenshot({ path: 'test-results/nummern-ipad.png' });

      // ändern: Antippen öffnet das Formular, eigenes Symbol wählen
      await card.click();
      const edit = page.getByRole('dialog', { name: 'Nummer ändern' });
      await expect(edit.getByLabel('Sprechzeiten (optional)')).toHaveValue('Mo–Fr 8–12 Uhr\nDi + Do 15–18 Uhr');
      await edit.getByRole('radio', { name: 'Symbol 🏥' }).click();
      await edit.getByRole('button', { name: 'Speichern' }).click();
      await expect(card.locator('.contact-ico')).toHaveText('🏥');

      // löschen im Formular, ohne Rückfrage – mit Rückgängig (alles kommt wieder, auch Sprechzeiten)
      await card.click();
      await page.getByRole('dialog', { name: 'Nummer ändern' }).getByRole('button', { name: 'Löschen' }).click();
      await expect(card).toHaveCount(0);
      await page.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(card).toContainText('Di + Do 15–18 Uhr');
      await expect(card.locator('.contact-ico')).toHaveText('🏥');
    });

    test('iPhone: Karten volle Breite, Sprechzeiten lesbar', async ({ page }) => {
      await page.setViewportSize(IPHONE);
      await page.goto('/#/contacts');
      const card = page.locator('.contact-card', { hasText: 'Zahnärztin' });
      await expect(card).toContainText('Mo–Fr 8–12 Uhr');
      const vp = page.viewportSize()!;
      for (const el of [card, page.getByRole('button', { name: /Vorschlag übernehmen/ })]) {
        const b = (await el.boundingBox())!;
        expect(b.x + b.width, 'nichts ragt über den Rand').toBeLessThanOrEqual(vp.width);
      }
      await page.screenshot({ path: 'test-results/nummern-iphone.png' });
      await card.click();
      await expect(page.getByRole('dialog', { name: 'Nummer ändern' })).toBeVisible();
      await page.screenshot({ path: 'test-results/nummern-formular-iphone.png', fullPage: true });
      await page.keyboard.press('Escape');
    });
  });

  test.describe('Wand-iPad', () => {
    test.use({ storageState: auth('wall') });
    test('Kinder sehen alles, können aber nichts ändern (kein Eintragen, kein Antippen)', async ({ page }) => {
      await page.setViewportSize(IPAD);
      await page.goto('/#/contacts');
      await expect(page.locator('.contact-card', { hasText: 'Polizei' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Nummer eintragen' })).toHaveCount(0);
      await expect(page.locator('button.contact-card')).toHaveCount(0);
    });
  });
});
