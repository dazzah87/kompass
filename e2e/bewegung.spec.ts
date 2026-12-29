// Bewegung und Bediengefühl: Drücken ist überall spürbar, Fenster und Meldungen kommen und gehen weich,
// „Bewegung reduzieren“ gilt immer, ein zweiter Finger stört das Wischen nicht.
import { test, expect, auth, IPAD, freshData, swipeLeft, seedEventToday, chooseView, settled } from './helpers.ts';
import type { Locator, Page } from '@playwright/test';

freshData();
test.use({ storageState: auth('admin') });

/** Finger liegt auf dem Element: Größe (Breite im Vergleich zu vorher) und Deckkraft; losgelassen wird daneben, damit nichts auslöst */
async function pressed(page: Page, el: Locator) {
  const before = (await el.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await settled(page); // Übergang (--dur-fast) zu Ende
  const res = { scale: (await el.boundingBox())!.width / before.width, opacity: await el.evaluate((e) => +getComputedStyle(e).opacity) };
  await page.mouse.move(before.x + before.width / 2, before.y + before.height + 200);
  await page.mouse.up();
  return res;
}

const addTodo = async (page: Page, title: string) => {
  await page.evaluate(
    (title) =>
      fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, list: 'chores', memberId: null, repeat: 'none' }),
      }),
    title,
  );
  // Erst wenn die Ansicht steht: Mitten im Nachladen von „Aufgaben“ neu laden bricht das Nachladen ab, darauf lädt die App selbst
  // neu (lazy.tsx) und kommt dem Test in die Quere (Safari: „Frame load interrupted“)
  await expect(page.locator('.board')).toBeVisible();
  await page.reload();
  const row = page.locator('.item', { hasText: title });
  await expect(row).toBeVisible();
  return row;
};

test('Drücken ist spürbar: Leiste gibt nach, Menüzeilen werden blasser', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  const nav = page.locator('.side .nav-btn', { hasText: 'Aufgaben' });
  await expect(nav).toBeVisible();
  expect((await pressed(page, nav)).scale).toBeCloseTo(0.95, 2);
  // Menüzeilen schrumpfen nicht, sie werden blasser
  await page.getByRole('button', { name: 'Neu', exact: true }).click();
  const item = page.locator('.menu-item', { hasText: 'Termin' });
  await expect(item).toHaveCSS('opacity', '1');
  expect(await pressed(page, item)).toEqual({ scale: 1, opacity: 0.7 });
});

test('„Bewegung reduzieren“: Drücken nur blasser, Fenster ohne Bewegung', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  const nav = page.locator('.side .nav-btn', { hasText: 'Aufgaben' });
  await expect(nav).toBeVisible();
  expect(await pressed(page, nav)).toEqual({ scale: 1, opacity: 0.7 });
  // große Karten (Kinder, Belohnungen, Tag) haben einen eigenen Wert: auch der gilt dann nicht
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.className = 'press kid-card';
    b.textContent = 'Karten-Probe';
    b.style.cssText = 'position:fixed;top:200px;left:300px;width:200px;height:100px;z-index:9999';
    document.body.append(b);
  });
  const card = page.getByRole('button', { name: 'Karten-Probe' });
  expect(await pressed(page, card)).toEqual({ scale: 1, opacity: 0.7 });
  await card.evaluate((e) => e.remove());
  await page.getByRole('button', { name: 'Neu', exact: true }).click();
  await page.locator('.menu-item', { hasText: 'Termin' }).click();
  await expect(page.locator('.modal')).toBeVisible();
  expect(await page.locator('.modal').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
});

test('Fenster gleitet hoch, auch ohne @starting-style (Safari 16)', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  await page.getByRole('button', { name: 'Neu', exact: true }).click();
  await page.locator('.menu-item', { hasText: 'Termin' }).click();
  await expect(page.locator('.modal')).toBeVisible();
  expect(await page.locator('.modal').evaluate((e) => getComputedStyle(e).animationName)).toBe('modal-in');
});

test('Verschobener Termin schießt beim Loslassen nicht über das Ziel hinaus', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  // abends, hinter allen anderen: zieht er an einem vorbei, ordnet React ihn um und der Fehler bliebe verborgen
  await seedEventToday('Loslass-Probe', 20, 0, 60);
  await page.goto('/#/calendar');
  await chooseView(page, 'Woche');
  const blk = page.locator('.blk', { hasText: 'Loslass-Probe' });
  await blk.scrollIntoViewIfNeeded();
  const box = (await blk.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.mouse.down();
  await expect(blk).toHaveClass(/dragging/); // lange gehalten
  await page.mouse.move(box.x + box.width / 2, box.y + 10 + 92, { steps: 6 }); // zwei Stunden
  // jedes Bild ab dem Loslassen: tiefste Stelle des Termins
  await blk.evaluate((el) => {
    const w = window as unknown as { lowest: number };
    w.lowest = 0;
    const look = () => {
      w.lowest = Math.max(w.lowest, el.getBoundingClientRect().top);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.mouse.up();
  await expect(page.locator('.toast')).toContainText('22:00–23:00');
  await expect.poll(async () => Math.round((await blk.boundingBox())!.y - box.y)).toBe(92);
  const lowest = await page.evaluate(() => (window as unknown as { lowest: number }).lowest);
  expect(lowest - box.y).toBeLessThan(100);
});

test('Meldung blendet beim Schließen aus und ist dann weg', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  const row = await addTodo(page, 'Meldung-Probe');
  await swipeLeft(page, row);
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  // merkt sich, ob die Meldung vor dem Verschwinden ausgeblendet wurde
  await page.evaluate(() => {
    const w = window as unknown as { left: boolean };
    new MutationObserver(() => {
      if (document.querySelector('.toast.leaving')) w.left = true;
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(toast).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { left?: boolean }).left)).toBe(true);
  await expect(row).toBeVisible();
});

test('Zweiter Finger beim Wischen: die Zeile bleibt beim ersten', async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  const row = await addTodo(page, 'Finger-Probe');
  const b = (await row.boundingBox())!;
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.6, y, { steps: 4 });
  const shift = () => row.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41);
  const before = await shift();
  expect(before).toBeLessThan(-20);
  await row.evaluate((e) => {
    const second = { bubbles: true, pointerId: 77, isPrimary: false, clientX: 60, clientY: 60 };
    e.dispatchEvent(new PointerEvent('pointerdown', second));
    e.dispatchEvent(new PointerEvent('pointerup', second));
  });
  await page.waitForTimeout(300); // so lange liefe das Zurückgleiten
  expect(await shift()).toBe(before);
  await page.mouse.move(b.x + b.width * 0.8, y, { steps: 4 });
  await page.mouse.up();
  await expect(row).toBeVisible();
});

/** Bremst alle Bewegungen (Dauer 1,5 s), damit man mitten hineinsehen kann */
const slow = (page: Page) => page.addStyleTag({ content: ':root { --dur: 1.5s !important }' });
/** Bewegungen am Element (Name des Übergangs egal): Ziel ::before oder das Element selbst */
const moves = (el: Locator) =>
  el.evaluate((e) =>
    e.getAnimations({ subtree: true }).flatMap((a) => {
      const k = a.effect as KeyframeEffect;
      return a instanceof CSSTransition ? [] : [{ pseudo: k.pseudoElement, from: String(k.getKeyframes()[0]!.transform ?? '') }];
    }),
  );

test('Abgehakte Aufgabe gleitet nach unten, die anderen rücken auf', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await addTodo(page, 'Gleit-Probe 1');
  await addTodo(page, 'Gleit-Probe 2');
  await slow(page);
  const wrap = (t: string) => page.locator('.item-wrap', { hasText: t });
  const [one, two] = [wrap('Gleit-Probe 1'), wrap('Gleit-Probe 2')];
  const before = (await two.boundingBox())!.y;
  await one.getByRole('button', { name: 'erledigt' }).click();
  await expect(one.locator('.item')).toHaveClass(/done/);
  expect((await moves(one)).map((m) => m.from)).toContainEqual(expect.stringMatching(/translate\(0px, -\d/)); // kommt von oben
  const mid = (await two.boundingBox())!.y;
  // Erledigtes ist halb durchsichtig: Es zieht unter der offenen durch
  expect([await one.evaluate((e) => getComputedStyle(e).zIndex), await two.evaluate((e) => getComputedStyle(e).zIndex)]).toEqual([
    'auto',
    '1',
  ]);
  await settled(page);
  const after = (await two.boundingBox())!.y;
  expect(after).toBeLessThan(before);
  expect(mid).toBeGreaterThan(after); // war unterwegs, nicht gesprungen
  expect((await one.boundingBox())!.y).toBeGreaterThan(after);
});

test('Reiter: Markierung wandert zum gewählten, danach trägt sie der Knopf', { tag: '@safari' }, async ({ page }) => {
  await page.setViewportSize(IPAD);
  await page.goto('/#/calendar');
  await chooseView(page, 'Tag');
  await settled(page);
  const month = page.getByRole('tab', { name: 'Monat' });
  const bg = () => month.evaluate((e) => getComputedStyle(e).backgroundColor);
  await slow(page);
  await month.click();
  await expect(month).toHaveAttribute('aria-selected', 'true');
  expect((await moves(month)).filter((m) => m.pseudo === '::before')).toEqual([
    { pseudo: '::before', from: expect.stringMatching(/translate\(-\d/) as unknown },
  ]);
  expect(await bg()).toBe('rgba(0, 0, 0, 0)');
  await settled(page);
  expect(await bg()).not.toBe('rgba(0, 0, 0, 0)');
});

test('„Bewegung reduzieren“: Aufgaben und Reiter stehen sofort am Ziel', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(IPAD);
  await page.goto('/#/chores');
  await addTodo(page, 'Still-Probe');
  const row = page.locator('.item-wrap', { hasText: 'Still-Probe' });
  await slow(page);
  await row.getByRole('button', { name: 'erledigt' }).click();
  await expect(row.locator('.item')).toHaveClass(/done/);
  expect(await moves(row)).toEqual([]);
  await page.goto('/#/calendar');
  await chooseView(page, 'Tag');
  const month = page.getByRole('tab', { name: 'Monat' });
  await month.click();
  await expect(month).toHaveAttribute('aria-selected', 'true');
  expect(await moves(month)).toEqual([]);
});

/** Tippt auf „Alle“ und sammelt die gelaufenen Übergänge der ersten Person und des Farbrings (Eigenschaft ⇒ Dauer in s).
 *  Gemeldet vom Browser selbst: einzelne Bilder abzutasten verpasst auf langsamen Rechnern kurze Übergänge. */
const foldRuns = (page: Page) =>
  page.evaluate(async () => {
    const person = document.querySelector('.fold-item')!;
    const ring = document.querySelector('.fold-ring')!;
    const runs = { person: {} as Record<string, number>, ring: {} as Record<string, number> };
    const note = (e: Event) => {
      const t = e as TransitionEvent;
      const who = t.target === person ? runs.person : t.target === ring ? runs.ring : null;
      if (who) who[t.propertyName] = +t.elapsedTime.toFixed(2);
    };
    document.addEventListener('transitionend', note);
    document.querySelector<HTMLElement>('.family-bar > .ring-btn')!.click();
    await new Promise((r) => setTimeout(r, 1500));
    document.removeEventListener('transitionend', note);
    return { ...runs, opacity: +getComputedStyle(person).opacity };
  });

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  const calm = reducedMotion === 'reduce';
  test(
    `Personen oben klappen sichtbar ein und aus (${calm ? '„Bewegung reduzieren“: nur überblenden' : 'gleitend'})`,
    { tag: '@safari' },
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize(IPAD);
      await page.goto('/#/calendar');
      await expect(page.locator('.family-bar.shut')).toBeVisible();
      for (const open of [true, false]) {
        const f = await foldRuns(page);
        expect(f.person.opacity, 'Person blendet').toBeGreaterThanOrEqual(0.15);
        expect(f.ring.opacity, 'Ring blendet').toBeGreaterThanOrEqual(0.15);
        if (calm) expect([f.person.transform, f.ring.transform]).toEqual([undefined, undefined]);
        else expect(f.person.transform, 'Person gleitet').toBeGreaterThanOrEqual(0.4);
        expect(f.opacity).toBe(open ? 1 : 0);
      }
    },
  );
}
