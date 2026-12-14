// ENTWURF: Vorschau „Scroll-Hinweis“ – nur zum Ansehen, kein dauerhafter Test.
import { test, auth, IPAD, IPHONE, adminApi, freshData } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });
const OUT = process.env.VORSCHAU_OUT ?? 'test-results';

for (const v of ['a', 'b']) {
  test(`Variante ${v}`, async ({ page }) => {
    await adminApi('/test/reset');
    await page.setViewportSize(IPAD);
    await page.goto(`/?scrollhint=${v}#/chores`);
    await page.locator('.board .card').first().waitFor();
    await page.evaluate(async () => {
      const ms = await fetch('/api/members').then((r) => r.json()) as { id: string }[];
      const names = ['Zimmer aufräumen', 'Blumen gießen', 'Spülmaschine ausräumen', 'Müll rausbringen', 'Tisch decken', 'Wäsche falten', 'Schuhe wegräumen', 'Hausaufgaben', 'Zähne putzen', 'Bett machen'];
      for (const title of names) await fetch('/api/todos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, list: 'chores', memberId: ms[0]!.id, repeat: 'none' }) });
    });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${v}-ipad-aufgaben.png` });
    await page.goto(`/?scrollhint=${v}#/settings`);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/${v}-ipad-einstellungen.png` });
    await page.setViewportSize(IPHONE);
    await page.goto(`/?scrollhint=${v}#/settings`);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/${v}-iphone-einstellungen.png` });
    await page.goto(`/?scrollhint=${v}#/calendar`);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/${v}-iphone-kalender.png` });
  });
}
