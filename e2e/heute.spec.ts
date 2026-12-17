// Entwurf „Heute“: drei Varianten der Tagesbühne – Inhalt je Tageszeit, gleichzeitige Termine; mit SHOTS=<ordner> auch Bilder zum Auswählen.
import { test, expect, auth, IPAD, IPHONE, freshData } from './helpers.ts';
import type { Page } from '@playwright/test';

freshData();
const at = (h: number, m = 0) => new Date(new Date().setHours(h, m, 0, 0));
/** Bild zum Auswählen: mit der echten Schrift (die Tests erzwingen sonst überall DejaVu Sans) */
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.evaluate(async () => {
    for (const st of document.querySelectorAll('style')) if (st.textContent?.includes('DejaVu')) st.remove();
    await document.fonts.ready;
  });
  await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};

/** Ein glaubwürdiger Familientag statt der Prüf-Termine aus setup.ts – mit drei gleichzeitigen Terminen um 15:30 */
async function realisticDay(page: Page) {
  await page.evaluate(async () => {
    const day = new Date(new Date().setHours(0, 0, 0, 0));
    const q = `from=${day.toISOString()}&to=${new Date(+day + 3 * 864e5).toISOString()}`;
    const old = (await (await fetch(`/api/events?${q}`)).json()) as { id: string; origin: string; local?: { id: string } }[];
    for (const e of old) if (e.origin === 'local') await fetch(`/api/events/${e.local?.id ?? e.id}`, { method: 'DELETE' });
    const all = (await (await fetch('/api/members')).json()) as { id: string; parent?: boolean }[];
    const m = all.map((x) => x.id);
    const adult = all.find((x) => x.parent)?.id ?? m[0];
    const add = async (d: number, h: number, min: number, dur: number, title: string, who: string[], location?: string) => {
      const s = new Date(+day + d * 864e5);
      s.setHours(h, min, 0, 0);
      const end = new Date(+s + dur * 60_000).toISOString();
      const r = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, start: s.toISOString(), end, allDay: false, memberIds: who, ...(location ? { location } : {}) }),
      });
      return { id: ((await r.json()) as { id: string }).id, end };
    };
    await add(0, 7, 45, 330, 'Schule', [m[2]!]);
    await add(0, 8, 30, 480, 'Büro', [m[0]!]);
    await add(0, 9, 0, 180, 'Homeoffice', [m[1]!]);
    await add(0, 13, 0, 45, 'Zahnarzt', [m[1]!], 'Praxis am Markt');
    const fb = await add(0, 15, 30, 90, 'Fußballtraining', [m[2]!], 'Sportplatz Nord');
    const ride = await fetch('/api/events/rides', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: fb.id, to: adult, from: adult, end: fb.end }),
    });
    if (!ride.ok) throw new Error(`Fahrt: ${ride.status} ${await ride.text()}`);
    await add(0, 15, 30, 60, 'Elternabend Schule', [m[0]!], 'Grundschule');
    await add(0, 15, 40, 50, 'Physiotherapie', [m[1]!]);
    await add(0, 18, 30, 75, 'Abendessen bei Oma', []);
    await add(1, 7, 45, 330, 'Schule', [m[2]!]);
    await add(1, 9, 30, 60, 'Elterngespräch Kita', [m[0]!, m[1]!], 'Kita Sonnenschein');
    await add(1, 16, 0, 60, 'Schwimmkurs', [m[2]!], 'Hallenbad');
  });
}

test.describe('Heute (Entwurf)', () => {
  test.use({ storageState: auth('admin') });
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/today');
    await realisticDay(page);
  });
  const open = async (page: Page, variant: string, time: Date) => {
    await page.clock.setFixedTime(time);
    await page.goto(`/#/today?${variant}`);
    await page.reload(); // gleiche Adresse: sonst bliebe die Seite mit der alten Uhr stehen
  };

  test(
    '1 Als Nächstes: Abstand statt zweiter Uhrzeit, gleichzeitige Termine nebeneinander, abends morgen',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPAD);
      await open(page, 'next', at(14, 50));
      await expect(page.locator('.nx-when')).toHaveText(/^In 40 Min\.$/);
      await expect(page.locator('.nx-card')).toHaveCount(3); // 15:30, 15:35/15:40 – alle innerhalb von 15 Min.
      await expect(page.locator('.lanes-now')).toHaveCount(1);
      await shot(page, '1-gleichzeitig-ipad');
      await open(page, 'next', at(12, 40));
      await shot(page, '1-einzeln-ipad');
      await open(page, 'next', at(19, 30));
      await expect(page.locator('.nx-when')).toHaveText(/^Morgen, /);
      await expect(page.locator('.lanes-now')).toHaveCount(0); // abends geht es um morgen: keine Jetzt-Nadel
      await shot(page, '1-abend-ipad');
    },
  );

  test('2 Fahrplan: große Bahnen, die nächsten Termine zeigen den Abstand', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await open(page, 'lanes', at(14, 50));
    await expect(page.locator('.lanes.big')).toBeVisible();
    await expect(page.locator('.lane-ev.soon')).toHaveCount(3);
    await expect(page.locator('.lane-ev.soon').first()).toContainText('in 40 Min.');
    await shot(page, '2-fahrplan-ipad');
  });

  test('3 Je Person: eine Spalte pro Person, Wahl bleibt am Gerät', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await open(page, 'people', at(14, 50));
    await expect(page.locator('.pc-col').first()).toBeVisible();
    expect(await page.locator('.pc-col').count()).toBeGreaterThanOrEqual(3); // je Person eine Spalte
    await shot(page, '3-je-person-ipad');
    await page.getByRole('button', { name: '2 · Fahrplan' }).click();
    await page.goto('/#/calendar');
    await page.goto('/#/today');
    await expect(page.locator('.lanes.big')).toBeVisible();
  });

  test('dunkel und iPhone: nichts läuft seitlich über', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ theme: 'dark' })));
    await page.setViewportSize(IPAD);
    await open(page, 'next', at(14, 50));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await shot(page, '1-dunkel-ipad');
    await page.setViewportSize(IPHONE);
    for (const v of ['next', 'lanes', 'people']) {
      await open(page, v, at(14, 50));
      await expect(page.locator('.td')).toBeVisible();
      expect(await page.locator('.td').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    }
  });
});
