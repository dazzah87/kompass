// Darstellung der Termine: 1 Std. bei „Kompakt“, vergangene Termine über anderen, „+N“ im Monat unter vielen Balken.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, auth, chooseView, adminApi, freshData, IPAD, IPHONE } from './helpers.ts';
import { now } from './clock.ts';

freshData();
test.beforeEach(async () => {
  await adminApi('/test/reset');
});
test.use({ storageState: auth('admin'), viewport: { width: 1024, height: 768 } }); // kleines Wand-iPad

const day = (offset: number) => {
  const d = now();
  d.setDate(d.getDate() + offset);
  return d;
};
const at = (offset: number, h: number, m = 0) => {
  const d = day(offset);
  d.setHours(h, m, 0, 0);
  return d;
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const timed = (title: string, s: Date, min: number) =>
  adminApi('/events', {
    title,
    start: s.toISOString(),
    end: new Date(+s + min * 60_000).toISOString(),
    allDay: false,
    memberIds: [],
  }) as Promise<{ id: string }>;

test('Woche „Kompakt“: 1 Std. mit „von – bis“ über dem Titel, nichts abgeschnitten', async ({ page }) => {
  // nächste Woche (Mo–So, auch an einem Sonntag): volle Spaltenbreite – Mittwoch und Donnerstag der nächsten Woche
  const nextMon = (8 - day(0).getDay()) % 7 || 7;
  await timed('Fussballtraining', at(nextMon + 2, 16, 45), 60);
  await timed('Früh', at(nextMon + 3, 5), 60);
  await timed('Spät', at(nextMon + 3, 22), 60); // langer Tag ⇒ Stunden nicht gestreckt
  await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ density: 'compact' })));
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  await page.getByRole('button', { name: 'Weiter' }).click();
  const blk = page.locator('.blk', { hasText: 'Fussballtraining' });
  await blk.scrollIntoViewIfNeeded();
  await expect(blk).toHaveClass(/\bsnug\b/);
  await expect(blk.locator('.bm')).toHaveText('16:45 – 17:45');
  const [time, title, box] = await blk.evaluate((el) =>
    [el.querySelector('.bm')!, el.querySelector('.bt')!, el].map((x) => x.getBoundingClientRect()),
  );
  expect(title!.top).toBeGreaterThanOrEqual(time!.bottom - 1); // eigene Zeile
  expect(title!.bottom).toBeLessThanOrEqual(box!.bottom);
});

test('Woche: vergangener Termin über einem früheren ist ganz grau – auch die Uhrzeit', async ({ page }) => {
  await adminApi('/settings', { calendar: { dimPast: true } }, 'PUT');
  await timed('Früher Termin', at(-1, 8), 180);
  await timed('Putzhilfe', at(-1, 9, 30), 120);
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  if (day(-1).getDay() === 0) await page.getByRole('button', { name: 'Zurück' }).click(); // gestern war Sonntag ⇒ letzte Woche
  const blk = page.locator('.blk.past.over', { hasText: 'Putzhilfe' });
  await expect(blk).toBeVisible();
  const [time, title] = await blk.evaluate((el) => ['.bm', '.bt'].map((s) => getComputedStyle(el.querySelector(s)!).color));
  expect(time).toBe(title);
});

test('Monat: unter vielen Balken steht „+N weitere“ ganz sichtbar neben der Tageszahl', async ({ page }) => {
  const mon = day(-((now().getDay() + 6) % 7)); // Montag dieser Woche: immer im Monat zu sehen
  const end = new Date(mon);
  end.setDate(end.getDate() + 7);
  for (const t of ['Urlaub A', 'Urlaub B', 'Ferien C', 'Kita zu D'])
    await adminApi('/events', { title: t, start: iso(mon), end: iso(end), allDay: true, memberIds: [] });
  for (let i = 0; i < 7; i++) {
    const s = new Date(mon);
    s.setDate(s.getDate() + i);
    s.setHours(10, 0, 0, 0);
    await timed(`Termin ${i}`, s, 60);
  }
  await page.goto('/#/calendar');
  await chooseView(page, 'Monat');
  const more = page.locator('.mmore').first();
  await expect(more).toBeVisible();
  await expect(more).toHaveText(/^\+\d+ weitere$/);
  const [m, cell, d] = await more.evaluate((el) =>
    [el, el.parentElement!, el.parentElement!.querySelector('.d')!].map((x) => x.getBoundingClientRect()),
  );
  expect(m!.bottom).toBeLessThanOrEqual(cell!.bottom); // ganz in der Kachel
  expect(m!.right).toBeLessThanOrEqual(cell!.right);
  expect(Math.abs(m!.top + m!.height / 2 - (d!.top + d!.height / 2))).toBeLessThan(3); // kein Eintrag passt: auf Höhe der Tageszahl
});

test('Monat: Symbol vorn hängt am Titel, das Wort darf trotzdem trennen (kein „Wochenein / kauf“)', async ({ page }) => {
  await timed('🛒 Wocheneinkauf', at(now().getDate() > 1 ? -1 : 1, 9), 60); // nicht heute: die Kachel ist voll (setup.ts)
  await page.goto('/#/calendar');
  await chooseView(page, 'Monat');
  const title = page.locator('.mchip .mtt', { hasText: 'Wocheneinkauf' }).first();
  await expect(title.locator('.sym')).toBeVisible();
  expect(await title.locator('.sym').evaluate((el) => el.textContent)).toBe('🛒\u00A0'); // Symbol mit geschützter Leerstelle in eigenem Element …
  expect(await title.evaluate((el) => el.lastChild?.textContent)).toBe('Wocheneinkauf'); // … das Wort steht frei
});

test('iPhone-Liste: kleine Gesichter neben dem Namen ohne unlesbare Kürzel', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await adminApi('/events', {
    title: 'Zu zweit',
    start: at(0, 15).toISOString(),
    end: at(0, 16).toISOString(),
    allDay: false,
    memberIds: ['m-1', 'm-2'],
  });
  await page.goto('/#/calendar');
  const who = page.locator('.ag-who').first();
  await expect(who).toContainText('Nutzer');
  await expect(who.locator('.initial')).toBeHidden();
});

test('iPhone-Liste: mit Fotos stehen alle Namen und der Ort auf einer Linie', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await adminApi('/events', {
    title: 'Mit Fotos',
    location: 'Sportplatz',
    start: at(0, 15).toISOString(),
    end: at(0, 16).toISOString(),
    allDay: false,
    memberIds: ['m-1', 'm-2'],
  });
  await page.goto('/#/calendar');
  const png = [...readFileSync(join(import.meta.dirname, 'fixtures', 'tile.png'))];
  const photo = (method: 'PUT' | 'DELETE') =>
    page.evaluate(
      async ([m, bytes]) => {
        for (const id of ['m-1', 'm-2'])
          await fetch(`/api/members/${id}/photo`, {
            method: m,
            headers: { 'Content-Type': 'image/png' },
            body: m === 'PUT' ? new Uint8Array(bytes) : undefined,
          });
      },
      [method, png] as const,
    );
  await photo('PUT');
  try {
    await page.reload();
    const hint = page.locator('.ag-item', { hasText: 'Mit Fotos' }).locator('.hint');
    await expect(hint.locator('img.photo')).toHaveCount(2);
    // Unterkante der Schrift: „Nutzer 1“, „Nutzer 2“ (nach dem Komma) und der Punkt vor dem Ort – Foto als erstes Element darf die Linie nicht verschieben
    const bottoms = await hint.evaluate((el) => {
      const words = [...el.querySelectorAll('.ag-who')].map((w) => w.lastChild!);
      const dot = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.includes('·'))!; // Ort selbst bricht schmal um
      return [...words, dot].map((n) => {
        const r = document.createRange();
        r.selectNodeContents(n);
        return Math.round(r.getBoundingClientRect().bottom);
      });
    });
    expect(new Set(bottoms).size, `Schrift-Unterkanten ${bottoms.join(', ')}`).toBe(1);
  } finally {
    await photo('DELETE');
  }
});

test('Monat: in voller Kachel steht „+N weitere“ als letzte Zeile, Titel einzeilig mit „…“ ohne Trennung', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  await chooseView(page, 'Monat');
  const cell = page.locator('.mcell.today'); // setup.ts: zwölf Termine heute
  const more = cell.locator('.mmore');
  await expect(more).toHaveText(/^\+\d+ weitere$/);
  const [m, box, last] = await Promise.all([more.boundingBox(), cell.boundingBox(), cell.locator('.mchip').last().boundingBox()]);
  expect(m!.y, 'unter dem letzten Eintrag').toBeGreaterThanOrEqual(last!.y + last!.height - 1);
  expect(m!.y + m!.height, 'ganz in der Kachel').toBeLessThanOrEqual(box!.y + box!.height);
  // Titel: eine Zeile, „…“ statt Silbentrennung
  const tt = cell.locator('.mchip .mtt').first();
  expect(await tt.evaluate((el) => [getComputedStyle(el).whiteSpace, getComputedStyle(el).textOverflow])).toEqual(['nowrap', 'ellipsis']);
});

test('iPhone-Liste: weiche Kante beim Scrollen beginnt erst unter der klebenden Tagesüberschrift', async ({ page }) => {
  await page.setViewportSize(IPHONE);
  await page.goto('/#/calendar');
  const head = page.locator('.ag-head.today');
  await expect(head).toBeVisible();
  const [offset, h] = await Promise.all([
    page.locator('.agenda').evaluate((el) => {
      const probe = el.appendChild(document.createElement('div')); // calc(…) in --sh-o in Pixel umrechnen
      probe.style.height = 'var(--sh-o)';
      const px = probe.getBoundingClientRect().height;
      probe.remove();
      return px;
    }),
    head.evaluate((el) => el.getBoundingClientRect().height),
  ]);
  expect(Math.abs(offset - h), 'Kante = Höhe der Überschrift (sonst ist „Heute …“ verblasst)').toBeLessThan(2);
});
