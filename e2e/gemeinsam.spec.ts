// Termine für mehrere Personen: neutral mit einem Abschnitt der Farbleiste je Person; Urlaub mit ausgewählten Personen am Wand-iPad.
import { test, expect, auth, adminApi, chooseView, freshData, noon } from './helpers.ts';
import { now } from './clock.ts';

freshData();
test.use({ storageState: auth('wall'), viewport: { width: 1024, height: 748 } });

const key = (offset: number) => {
  const d = now();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('Wand-iPad: Urlaub mit ausgewählten Personen steht unter „Vorfreude“', { tag: '@safari' }, async ({ page }) => {
  await adminApi('/settings', { features: { vacation: true } }, 'PUT');
  await adminApi('/events', { title: 'Skiurlaub', start: key(5), end: key(9), allDay: true, memberIds: ['m-1', 'm-3'], vacation: true });
  await page.goto('/#/start');
  await expect(page.locator('.bd-areas .st-vacation')).toContainText('Skiurlaub');
});

test('gemeinsamer Termin: beide Farben an der Leiste, einer allein ohne', { tag: '@safari' }, async ({ page }) => {
  // aus setup.ts: „Gemeinsam“ (Nutzer 1 und 2) und „Ferienlager“ (nur Nutzer 2)
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  const stripe = (title: string) =>
    page.locator('.adbar', { hasText: title }).evaluate((e) => getComputedStyle(e, '::after').backgroundImage);
  await expect(page.locator('.adbar', { hasText: 'Gemeinsam' })).toBeVisible();
  expect(await stripe('Gemeinsam')).toMatch(/gradient.*0, 128, 213.*0, 150, 143/);
  expect(await stripe('Ferienlager')).toBe('none');
});

test('Tagesansicht: Karte „Jetzt“ hat bei gemeinsamen Terminen die Farbleiste links', { tag: '@safari' }, async ({ page }) => {
  const at = (min: number) => new Date(+noon() + min * 60_000).toISOString();
  const { id } = (await adminApi('/events', {
    title: 'Läuft zusammen',
    start: at(-30),
    end: at(60),
    allDay: false,
    memberIds: ['m-1', 'm-2'],
  })) as { id: string };
  await page.goto('/#/calendar');
  await chooseView(page, 'Tag');
  const card = page.locator('.dn-now', { hasText: 'Läuft zusammen' });
  await expect(card).toBeVisible();
  const stripe = await card.evaluate((e) => {
    const s = getComputedStyle(e, '::after');
    return { width: s.width, colors: s.backgroundImage };
  });
  expect(stripe.width).toBe('6px');
  expect(stripe.colors).toMatch(/gradient.*0, 128, 213.*0, 150, 143/);
  await adminApi(`/events/${id}`, undefined, 'DELETE');
});

test('dunkles Design: Streifen hebt sich auch vom laufenden Termin in voller Personenfarbe ab', async ({ page }) => {
  const at = (min: number) => new Date(+noon() + min * 60_000).toISOString();
  await adminApi('/events', { title: 'Läuft allein', start: at(-30), end: at(60), allDay: false, memberIds: ['m-1'] });
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  const blk = page.locator('.blk.running', { hasText: 'Läuft allein' });
  await expect(blk).toBeVisible();
  await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  const [stripe, face] = await blk.evaluate((e) => [getComputedStyle(e, '::after'), getComputedStyle(e)].map((s) => s.backgroundColor));
  expect(stripe).toBe('rgb(0, 128, 213)'); // dieselbe Farbe wie in der Leiste gemeinsamer Termine (oben)
  expect(face).not.toBe(stripe);
});
