// Wand-Display (Kinder): abhaken ja, löschen und bearbeiten nein; „Mein Tag“ direkt aus der Leiste.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData } from './helpers.ts';

freshData();

test.describe('Wand-Display (Kinder)', () => {
  test.use({ storageState: auth('wall') });

  test('Aufgaben abhaken ja, löschen nein', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const check = page.getByRole('button', { name: 'Erledigt' }).first();
    await check.click();
    await expect(page.getByRole('button', { name: 'Wieder öffnen' }).first()).toBeVisible();
    await expect(page.locator('.item .del')).toHaveCount(0);
  });

  test('sieht den Stundenplan, kann ihn aber nicht bearbeiten', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.locator('.nav-btn', { hasText: 'Stundenplan' }).click();
    await expect(page.locator('.tt-line', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
  });

  test('„Mein Tag“ aus der Leiste: Kind wählen; Aufgabe für alle gibt dem Kind einen Stern; selbst angelegt erst ab morgen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
    await page.getByRole('menu', { name: 'Wer bist du?' }).getByRole('menuitem').first().click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day).toBeVisible();
    const stars = async () => Number((await day.locator('.kid-stars').textContent())!.match(/\d+/)![0]);
    await page.waitForLoadState('networkidle'); // Sternzahl geladen (vorher kurz 0)
    const before = await stars();
    const fam = day.locator('.kid-card', { has: page.getByLabel('Für alle') }).first();
    await fam.click();
    await expect(day.locator('.kid-stars')).toContainText(String(before + 1));
    await fam.click(); // zurück
    await expect(day.locator('.kid-stars')).toContainText(String(before));
    // selbst dazugenommen: Hinweis „ab morgen“, abhaken gibt heute keinen Stern
    await day.getByRole('button', { name: 'Aufgabe dazunehmen' }).click();
    await page.getByRole('button', { name: 'Lesen hinzufügen' }).click();
    await page.keyboard.press('Escape');
    const mine = day.locator('.kid-card', { hasText: 'Lesen' });
    await expect(mine).toContainText('ab morgen');
    await mine.click();
    await expect(mine).toHaveClass(/done/);
    await expect(day.locator('.kid-stars')).toContainText(String(before));
  });

  test('Termine lassen sich am Wand-iPad nicht versehentlich ziehen (öffnen geht)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.blk').first()).toBeVisible();
    await expect(page.locator('.blk.can-drag')).toHaveCount(0);
  });

  test('„an Schultagen“: Mo in „Mein Tag“, nicht am Feiertag und nicht am Wochenende', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const members = await adminApi('/members', undefined, 'GET') as { id: string; name: string }[];
    await adminApi('/todos', { title: 'Schulranzen packen', list: 'chores', memberId: members[2]!.id, repeat: 'school' });
    const dayOf = async (iso: string) => {
      await page.clock.setSystemTime(new Date(iso));
      await page.goto('/#/calendar');
      await page.reload();
      await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
      await page.getByRole('menu', { name: 'Wer bist du?' }).getByRole('menuitem', { name: members[2]!.name }).click();
      const day = page.getByRole('dialog', { name: /Mein Tag/ });
      await expect(day).toBeVisible();
      await page.waitForTimeout(400); // Kalender (Feiertage) geladen
      return day.locator('.kid-card', { hasText: 'Schulranzen packen' });
    };
    await expect(await dayOf('2026-12-07T12:00:00')).toBeVisible(); // Montag
    await expect(await dayOf('2026-12-25T12:00:00')).toHaveCount(0); // 1. Weihnachtstag (Freitag)
    await expect(await dayOf('2026-12-12T12:00:00')).toHaveCount(0); // Samstag
  });

  test('Belohnungen: Kind löst in „Mein Tag“ ein (Sterne weg), „Rückgängig“ gibt sie zurück; Vorlesen', async ({ page }) => {
    await adminApi('/settings', { todos: { rewards: true } }, 'PUT');
    await adminApi('/rewards', { title: 'Eis essen', icon: '🍦', cost: 1 });
    await adminApi('/rewards', { title: 'Ausflug', icon: '🎡', cost: 500 });
    await page.addInitScript(() => {
      (window as unknown as { spoken: string[] }).spoken = [];
      speechSynthesis.speak = (u: SpeechSynthesisUtterance) => { (window as unknown as { spoken: string[] }).spoken.push(u.text); };
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
    await page.getByRole('menu', { name: 'Wer bist du?' }).getByRole('menuitem').first().click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await day.getByRole('button', { name: 'Vorlesen' }).click();
    expect(await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken[0])).toMatch(/^Hallo .+! Noch \d+ Aufgabe/);
    await day.locator('.kid-card:not(.done)', { hasNot: page.getByLabel('Für alle') }).first().click(); // mind. ein Stern
    await expect(day.getByRole('button', { name: /Belohnungen · ⭐ [1-9]/ })).toBeVisible();
    await day.getByRole('button', { name: /Belohnungen/ }).click();
    const balance = page.locator('.reward-balance');
    await expect(balance).toHaveText(/⭐ [1-9]/);
    const have = Number((await balance.textContent())!.replace(/\D/g, ''));
    await expect(page.getByRole('button', { name: /Ausflug, 500 Sterne, noch \d+ Sterne/ })).toBeDisabled();
    await page.getByRole('button', { name: /Eis essen, 1 Sterne/ }).click();
    await expect(page.getByText('Eis essen eingelöst')).toBeVisible();
    await expect(balance).toHaveText(`⭐ ${have - 1}`);
    await expect(page.locator('.reward-pending')).toContainText('wartet auf die Eltern');
    await page.screenshot({ path: 'test-results/belohnungen-ipad.png' });
    await page.getByRole('button', { name: 'Rückgängig' }).click(); // Hinweis liegt über „Mein Tag“
    await expect(balance).toHaveText(`⭐ ${have}`);
  });
});
