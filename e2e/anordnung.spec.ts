// Audit 4 (I9, F9, F7, F8, I1): Anordnung am iPhone/iPad, Rückgängig-Hinweis nachts, leerer Stern, Farben im Dunkeln.
import type { Locator } from '@playwright/test';
import { addEventToday, adminApi, auth, chooseView, expect, freshData, IPAD, IPHONE, swipeLeft, test } from './helpers.ts';

freshData();
test.use({ storageState: auth('admin') });

const box = async (l: Locator) => (await l.boundingBox())!;

test('iPhone, Termin bearbeiten: „Löschen“ mit Abstand unter „Speichern“', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await page.goto('/');
  const id = await addEventToday(page, 'Anordnung Löschen', 15, 0, 60);
  try {
    await chooseView(page, 'Tag');
    await page.getByText('Anordnung Löschen').first().click();
    const dlg = page.getByRole('dialog');
    const del = await box(dlg.getByRole('button', { name: 'Löschen' }));
    const save = await box(dlg.getByRole('button', { name: 'Speichern' }));
    expect(del.y).toBeGreaterThan(save.y + save.height + 16);
  } finally {
    await adminApi(`/events/${id}`, undefined, 'DELETE');
  }
});

test('iPad: „Weiter“ bleibt beim Blättern an seinem Platz', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/');
  await chooseView(page, 'Woche');
  const next = page.getByRole('button', { name: 'Weiter' });
  const xs: number[] = [];
  for (let i = 0; i < 4; i++) {
    xs.push((await box(next)).x);
    await next.click();
  }
  expect(new Set(xs).size).toBe(1);
});

test('iPad: Pfeile sitzen dicht am Zeitraum, nicht mit fester Luft daneben', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/');
  await chooseView(page, 'Woche');
  const back = await box(page.getByRole('button', { name: 'Zurück' }));
  const next = await box(page.getByRole('button', { name: 'Weiter' }));
  const text = await box(page.locator('.period-fit > span'));
  const left = text.x - (back.x + back.width);
  const right = next.x - (text.x + text.width);
  // 8 px Abstand; Platzhalter für den breitesten Zeitraum lässt etwas mehr (vorher mind. 17em feste Breite: 31 px)
  expect(Math.max(left, right)).toBeLessThan(28);
});

test('Aufgaben: „Vorlagen“ und „+ Aufgabe“ als Paar unter der Liste', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  const col = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Vorlagen' }) }).first();
  const tpl = await box(col.getByRole('button', { name: 'Vorlagen' }));
  const add = await box(col.getByRole('button', { name: 'Aufgabe', exact: true }));
  // vorher stand „Vorlagen“ gleich unter den Aufgaben, „+ Aufgabe“ ganz unten – hunderte Pixel auseinander
  const gap = tpl.y > add.y ? tpl.y - (add.y + add.height) : tpl.x - (add.x + add.width);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(16);
});

test('iPhone, Monat: der Neu-Knopf verdeckt keine Tageszelle', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await page.goto('/');
  await chooseView(page, 'Monat');
  const fab = await box(page.locator('.fab'));
  const last = await box(page.locator('.mcell').last());
  expect(last.y + last.height).toBeLessThanOrEqual(fab.y);
});

test('iPhone, Einstellungen: Reiter blenden am Rand aus, solange weitere folgen; Pfeil zeigt „weiter“', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await page.goto('/#/settings');
  const tabs = page.locator('.tabs');
  await expect(tabs).toBeVisible();
  expect(await tabs.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  const fade = () =>
    tabs.evaluate((e) => [getComputedStyle(e).getPropertyValue('--sh-l').trim(), getComputedStyle(e).getPropertyValue('--sh-r').trim()]);
  await expect.poll(fade).toEqual(['0px', '72px']); // am Anfang: nur rechts Ausblendung
  const arrowAtTabs = async () =>
    page.locator('.sh-mark').evaluateAll(
      (ms, t) =>
        ms.some((m) => {
          const a = m.getBoundingClientRect();
          const b = t.getBoundingClientRect();
          return a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.right > b.right - 40;
        }),
      await tabs.elementHandle(),
    );
  await expect.poll(arrowAtTabs).toBe(true);
  // Antippen des Pfeils wischt die Reiter weiter
  await page.locator('.sh-mark[data-dir="right"]').click();
  await expect.poll(() => tabs.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0);
  await tabs.evaluate((e) => {
    e.scrollLeft = e.scrollWidth;
  });
  await expect.poll(fade).toEqual(['72px', '0px']); // am Ende: nur links
  await expect.poll(arrowAtTabs).toBe(false); // Gegenprobe: am Ende kein Pfeil
});

test('Einstellungen: Design-Kachel „Familie“ unterscheidbar, Personenkarten ohne Farbstreifen', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Anzeige' }).click();
  await expect(page.getByRole('radio', { name: 'Familie' }).locator('i svg')).toBeVisible();
  await page.locator('.tab', { hasText: 'Familie' }).click();
  const person = page.locator('.person').first();
  await expect(person).toBeVisible();
  expect(await person.evaluate((e) => getComputedStyle(e).borderLeftWidth)).toBe('0px');
});

test('Dunkel: Rückgängig-Hinweis hebt sich ab, „Mein Tag“ ruhig, leerer Stern bei 0 Sternen', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ theme: 'dark' }))); // Design dieses Geräts
  await page.goto('/#/chores');
  await page.evaluate(() =>
    fetch('/api/todos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Hinweis-Probe', list: 'chores', memberId: null, repeat: 'none' }),
    }),
  );
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const row = page.locator('.item', { hasText: 'Hinweis-Probe' });
  await swipeLeft(page, row);
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  // umgekehrt zum dunklen Blatt: heller Hinweis (vorher fest #2b2f37, auf #13232a kaum zu sehen)
  const lum = await toast.evaluate((e) => {
    const [r, g, b] = getComputedStyle(e).backgroundColor.match(/\d+/g)!.map(Number);
    return (r! + g! + b!) / 3;
  });
  expect(lum).toBeGreaterThan(180);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await page.reload();
  const kidCol = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
  await kidCol.getByRole('button', { name: 'Mein Tag' }).click();
  const day = page.locator('.kidday');
  await expect(day).toBeVisible();
  expect(await day.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(19, 35, 42)'); // --app, nicht mit der Personenfarbe gemischt
  await expect(day.locator('.kid-week .kid-week-none')).toBeVisible(); // noch kein Stern: blasser Stern
});

test('iPhone mit Home-Balken: der Neu-Knopf liegt über der unteren Leiste, die Leiste reicht bis zum Rand', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  // Home-Balken wie am echten iPhone (34 px unten) – Chromium kennt env(safe-area-inset-*) nur über diese Nachbildung
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride' as 'Emulation.setDeviceMetricsOverride', { insets: { bottom: 34 } } as never);
  await page.goto('/');
  const fab = await box(page.locator('.fab'));
  const side = await box(page.locator('.side'));
  // vorher zählte der Home-Balken doppelt: Leiste 34 px zu hoch, der Knopf verdeckte „Mehr“, darunter ein heller Streifen
  expect(fab.y + fab.height).toBeLessThanOrEqual(side.y);
  expect(side.y + side.height).toBe(IPHONE.height);
});
