// Entwurf „Heute“: Tagesbühne (A) und Familienzeitung (B) – Inhalt je Tageszeit; mit SHOTS=<ordner> auch Bilder zum Auswählen.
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

/** Nur für die Bilder: ein glaubwürdiger Familientag statt der Prüf-Termine aus setup.ts */
async function realisticDay(page: Page) {
  if (!process.env.SHOTS) return;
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
    await add(0, 18, 30, 75, 'Abendessen bei Oma', []);
    await add(1, 7, 45, 330, 'Schule', [m[2]!]);
    await add(1, 9, 30, 60, 'Elterngespräch Kita', [m[0]!, m[1]!], 'Kita Sonnenschein');
    await add(1, 16, 0, 60, 'Schwimmkurs', [m[2]!], 'Hallenbad');
  });
}

test.describe('Heute (Entwurf)', () => {
  test.use({ storageState: auth('admin') });

  test('A Bühne: ein Wichtiges oben, je Person eine Bahn, Nadel nur tagsüber', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/today?stage');
    await realisticDay(page);
    for (const [name, time] of [
      ['a-morgen-ipad', at(8, 15)],
      ['a-mittag-ipad', at(12, 40)],
    ] as const) {
      await page.clock.setFixedTime(time);
      await page.goto('/#/today?stage');
      await page.reload(); // gleiche Adresse: sonst bliebe die Seite mit der alten Uhr stehen
      await expect(page.locator('.hero')).toBeVisible();
      await expect(page.locator('.lane').first()).toBeVisible();
      await expect(page.locator('.lanes-now')).toHaveCount(1);
      await shot(page, name);
    }
    await page.clock.setFixedTime(at(19, 30));
    await page.reload();
    await expect(page.locator('.tb-date')).toContainText('Morgen ist');
    await expect(page.locator('.lanes-now')).toHaveCount(0); // abends geht es um morgen: keine Jetzt-Nadel
    await shot(page, 'a-abend-ipad');
  });

  test('beide Entwürfe im dunklen Design', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ theme: 'dark' })));
    await page.setViewportSize(IPAD);
    await page.clock.setFixedTime(at(12, 40));
    await page.goto('/#/today');
    await realisticDay(page);
    for (const d of ['stage', 'paper']) {
      await page.goto(`/#/today?${d}`);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.locator('.td')).toBeVisible();
      await shot(page, `${d === 'stage' ? 'a' : 'b'}-dunkel-ipad`);
    }
  });

  test('B Zeitung: Schlagzeile, Vorspann, drei Spalten; Umschalter merkt sich die Wahl', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.clock.setFixedTime(at(12, 40));
    await page.goto('/#/today');
    await realisticDay(page);
    await page.reload();
    await page.getByRole('button', { name: 'B · Zeitung' }).click();
    await expect(page.locator('.paper-head')).toHaveText(/Termin|freier Tag/);
    await expect(page.locator('.paper-cols > section')).toHaveCount(3);
    await shot(page, 'b-mittag-ipad');
    await page.goto('/#/calendar');
    await page.goto('/#/today');
    await expect(page.locator('.paper')).toBeVisible(); // Wahl bleibt am Gerät
    await page.clock.setFixedTime(at(19, 30));
    await page.reload();
    await expect(page.locator('.paper-dateline')).toContainText('Ausgabe für morgen');
    await shot(page, 'b-abend-ipad');
  });

  test('iPhone: alles untereinander, nichts läuft seitlich über', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.clock.setFixedTime(at(12, 40));
    await page.goto('/#/today');
    await realisticDay(page);
    for (const d of ['stage', 'paper']) {
      await page.goto(`/#/today?${d}`);
      await page.reload();
      await expect(page.locator('.td')).toBeVisible();
      expect(await page.locator('.td').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
      await shot(page, `${d === 'stage' ? 'a' : 'b'}-mittag-iphone`);
    }
  });
});
