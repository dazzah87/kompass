// Entwurf Startseite: große Uhr, Wetter, Woche als weiche Karten; mit SHOTS=<ordner> auch Bilder zum Auswählen.
import { test, expect, auth, IPAD, IPHONE, freshData, adminApi } from './helpers.ts';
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
    const q = `from=${new Date(+day - 7 * 864e5).toISOString()}&to=${new Date(+day + 8 * 864e5).toISOString()}`;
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
    await add(-1, 22, 0, 600, 'Nachtschicht', [m[1]!]);
    await add(2, 10, 30, 120, 'Wanderung', []);
    await add(-2, 17, 0, 60, 'Klavierstunde', [m[2]!]);
    const allDay = (d: number, title: string, who: string[]) => {
      const s = new Date(+day + d * 864e5);
      const k = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
      return fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, start: k(s), end: k(new Date(+s + 864e5)), allDay: true, memberIds: who }),
      });
    };
    await allDay(1, 'Schulausflug', [m[2]!]);
  });
}

/** Wetter wie vom Dienst (Tests sind ohne Netz) */
const weather = (page: Page) =>
  page.route('https://api.open-meteo.com/**', (r) => {
    const days = [0, 1, 2, 3, 4, 5].map((i) => new Date(Date.now() + i * 864e5).toISOString().slice(0, 10));
    return r.fulfill({
      json: {
        current: { temperature_2m: 4.2, apparent_temperature: 1, weather_code: 2, is_day: 1, wind_speed_10m: 12 },
        daily: {
          time: days,
          weather_code: [2, 61, 3, 0, 71, 2],
          temperature_2m_max: [6, 5, 7, 8, 2, 4],
          temperature_2m_min: [1, 2, 3, 0, -2, -1],
          precipitation_probability_max: [10, 80, 20, 0, 60, 10],
          sunrise: days.map((d) => `${d}T08:10`),
          sunset: days.map((d) => `${d}T16:00`),
        },
      },
    });
  });

test.describe('Startseite (Entwurf)', () => {
  test.use({ storageState: auth('admin') });
  test.beforeAll(async () => {
    await adminApi('/settings', { features: { weather: true } }, 'PUT');
  });
  test.afterAll(async () => {
    await adminApi('/settings', { features: { weather: false } }, 'PUT');
  });
  test.beforeEach(async ({ page }) => {
    await weather(page);
    await page.goto('/#/today');
    await realisticDay(page);
  });
  const open = async (page: Page, time: Date) => {
    await page.clock.setFixedTime(time);
    await page.goto('/#/today');
    await page.reload(); // gleiche Adresse: sonst bliebe die Seite mit der alten Uhr stehen
  };

  test(
    'iPad: eine Uhr (keine Kopfzeile), Wetter, Woche mit Jetzt-Linie, Ganztägigem und freiem Tag',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPAD);
      await open(page, at(14, 50));
      await expect(page.locator('.hb-time')).toHaveText('14:50');
      await expect(page.locator('.hdr')).toHaveCount(0); // Uhr und Datum nur einmal
      await expect(page.locator('.hb-wx-temp')).toContainText('4°');
      await expect(page.locator('.hb-wx-days li')).toHaveCount(3);
      await expect(page.locator('.hb-day')).toHaveCount(7);
      const today = page.locator('.hb-day.today');
      await expect(today.locator('.hb-now')).toHaveCount(1);
      // Jetzt-Linie steht vor dem ersten Termin, der noch nicht begonnen hat
      const after = today.locator('.hb-now + .hb-ev');
      await expect(after).toContainText('15:30');
      await expect(page.locator('.hb-banner', { hasText: 'Schulausflug' })).toBeVisible();
      await shot(page, 'start-ipad');
      // Person antippen filtert die Woche
      const chip = page.locator('.hb-person').first();
      await chip.click();
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await chip.click();
      // nächste Woche: keine Jetzt-Linie, „Diese Woche“ führt zurück
      await page.getByRole('button', { name: 'Nächste Woche' }).click();
      await expect(page.locator('.hb-day.today')).toHaveCount(0);
      await page.getByRole('button', { name: 'Diese Woche' }).click();
      await expect(page.locator('.hb-day.today')).toHaveCount(1);
    },
  );

  test('dunkel und iPhone: nichts läuft seitlich über', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ theme: 'dark' })));
    await page.setViewportSize(IPAD);
    await open(page, at(20, 30));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.hb-day.today .hb-now')).toHaveCount(1);
    await shot(page, 'start-dunkel-ipad');
    await page.setViewportSize(IPHONE);
    await open(page, at(14, 50));
    await expect(page.locator('.hb-week')).toBeVisible();
    expect(await page.locator('.hb').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await shot(page, 'start-iphone');
  });
});
