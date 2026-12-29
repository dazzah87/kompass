// Bilder für die README (docs/img), nicht Teil der Prüfungen: nach einer neuen Optik mit `npm run readme:bilder` erneuern.
// Nur erfundene Beispieldaten und feste Uhrzeit (Mi 10.03.2027, 14:20) ⇒ jedes Mal dieselben Ansichten.
import { join } from 'node:path';
import { adminApi, auth, expect, freshData, IPAD, IPHONE, test, WEATHER } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin'), deviceScaleFactor: 2 });

const NOW = new Date('2027-03-10T14:20:00');
const at = (day: number, h: number, m = 0) => new Date(2027, 2, day, h, m).toISOString();
const [PAPA, MAMA, KIND] = ['m-1', 'm-2', 'm-3'];
const EVENTS: [title: string, start: string, end: string, memberIds: string[], location?: string][] = [
  ['Zahnarzt', at(8, 10, 30), at(8, 11, 30), [MAMA], 'Praxis am Markt'],
  ['Turnen', at(8, 16), at(8, 17), [KIND], 'Sporthalle'],
  ['Projekt-Workshop', at(9, 9), at(9, 12), [PAPA]],
  ['Yoga', at(9, 18), at(9, 19, 30), [MAMA]],
  ['Teamrunde', at(10, 9), at(10, 10), [PAPA]],
  ['Fußball', at(10, 15), at(10, 16, 30), [KIND], 'Sportplatz'],
  ['Elternabend', at(10, 19), at(10, 20, 30), [PAPA, MAMA], 'Grundschule'],
  ['Kinderarzt', at(11, 8, 30), at(11, 9, 15), [MAMA, KIND], 'Praxis am Park'],
  ['Flötenstunde', at(11, 15, 30), at(11, 16, 15), [KIND], 'Musikschule'],
  ['Joggen', at(11, 18), at(11, 19), [PAPA]],
  ['Wocheneinkauf', at(12, 16), at(12, 17), []],
  ['Kino', at(12, 19, 30), at(12, 22), [PAPA, MAMA]],
  ['Flohmarkt', at(13, 10), at(13, 13), []],
  ['Brunch bei Oma', at(14, 11), at(14, 13, 30), []],
];

test.beforeAll(async () => {
  for (const [id, name, color, emoji] of [
    [PAPA, 'Papa', '#b8d8f8', '🧭'],
    [MAMA, 'Mama', '#b2dfdb', '🌿'],
    [KIND, 'Kind', '#fce7b2', '🦊'],
  ])
    await adminApi(`/members/${id}`, { name, color, emoji }, 'PATCH');
  await adminApi('/settings', { features: { weather: true, contacts: false, vacation: true, home: false } }, 'PUT');
  for (const [title, start, end, memberIds, location] of EVENTS)
    await adminApi('/events', { title, start, end, allDay: false, memberIds, location });
  await adminApi('/events', {
    title: 'Urlaub an der Ostsee',
    start: '2027-03-25',
    end: '2027-04-03',
    allDay: true,
    memberIds: [PAPA, MAMA, KIND],
  });
});

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const days = Array.from({ length: 6 }, (_, i) => `2027-03-${10 + i}`);
  const daily = {
    time: days,
    weather_code: [2, 0, 1, 61, 3, 2],
    temperature_2m_max: [13, 15, 14, 9, 10, 12],
    temperature_2m_min: [4, 5, 6, 5, 3, 4],
    precipitation_probability_max: [5, 0, 10, 80, 20, 10],
    sunrise: days.map((d) => `${d}T06:41`),
    sunset: days.map((d) => `${d}T18:15`),
  };
  const current = { ...WEATHER.current, temperature_2m: 12, apparent_temperature: 11, weather_code: 2 };
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: { current, daily } }));
});

for (const [file, size, hash, ready] of [
  ['start.png', IPAD, '/#/start', '.bd-agenda'],
  ['woche.png', IPAD, '/#/calendar', '.blk'],
  ['start-iphone.png', IPHONE, '/#/start', '.st-tile'],
] as const)
  test(file, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto(hash);
    await expect(page.locator(ready).filter({ hasText: 'Fußball' }).first()).toBeVisible();
    // die echte Schrift der App statt der Testschrift aus helpers.ts
    await page.addStyleTag({ content: '* { font-family: var(--font) !important; }' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.screenshot({ path: join(import.meta.dirname, '../docs/img', file), animations: 'disabled' });
  });
