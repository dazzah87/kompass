// Sterne mit Augenmaß: „Ohne Stern weiterführen“ je Aufgabe und Ansicht je Kind (Bilder mit Sternen, Liste mit Wochenziel).
import { test, expect, auth, IPAD, IPHONE, freshData } from './helpers.ts';
import { now } from './clock.ts';
import type { Page } from '@playwright/test';

freshData();

/** Erstes Kind mit „Mein Tag“ an der Aufgaben-Tafel: Spalte und Name */
async function firstKid(page: Page) {
  await page.goto('/#/chores');
  const col = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
  const label = await col.getByRole('button', { name: 'Mein Tag' }).getAttribute('aria-label');
  return { col, name: label!.replace('Mein Tag – ', '') };
}

const starsOf = (page: Page, name: string) =>
  page.evaluate(async (n) => {
    const ms = (await fetch('/api/members').then((r) => r.json())) as { id: string; name: string }[];
    const id = ms.find((m) => m.name === n)!.id;
    const s = (await fetch('/api/todos/stars').then((r) => r.json())) as Record<string, { week: number; total: number }>;
    return s[id]!;
  }, name);

/** Einstellungen → Kinder, Karte „Ansicht je Kind“ */
async function viewCard(page: Page) {
  await page.goto('/#/settings');
  await page.locator('.tab', { hasText: 'Kinder' }).click();
  return page.locator('.card', { has: page.locator('h2', { hasText: /^Ansicht je Kind$/ }) });
}

const putTodos = (page: Page, todos: object) =>
  page.evaluate(
    (t) => fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ todos: t }) }),
    todos,
  );

test.describe('Sterne mit Augenmaß', () => {
  test.use({ storageState: auth('admin') });

  test('Ansicht je Kind: Liste mit Wochenziel einschalten, Begrüßung einmal, zurück zu Bildern verliert nichts', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const first = await firstKid(page);
    const { name } = first;
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    // einmal mit Bildern öffnen (das Gerät merkt sich die Ansicht)
    await first.col.getByRole('button', { name: 'Mein Tag' }).click();
    await expect(day.locator('.kid-card').first()).toBeVisible();
    await expect(day.locator('.kid-welcome')).toHaveCount(0);
    await day.getByRole('button', { name: 'Schließen' }).click();

    const card = await viewCard(page);
    const pick = card.getByRole('group', { name: `Ansicht für ${name}` });
    await expect(pick.getByRole('radio', { name: 'Bilder' })).toHaveAttribute('aria-checked', 'true');
    await pick.getByRole('radio', { name: 'Liste' }).click();
    await expect(card.getByLabel(`Aufgaben je Woche für ${name}`)).toBeVisible();
    await card.getByLabel(`Taschengeld für ${name}`).fill('2,50');
    await card.getByLabel(`Aufgaben je Woche für ${name}`).click(); // verlassen = speichern
    await expect(card).toContainText('2,50 €, wenn das Ziel erreicht ist');
    await page.screenshot({ path: 'test-results/ansicht-einstellung-ipad.png' });
    try {
      const { col } = await firstKid(page);
      await col.getByRole('button', { name: 'Mein Tag' }).click();
      await expect(day.locator('.kid-welcome')).toContainText('Das ist jetzt deine Liste');
      await page.screenshot({ path: 'test-results/liste-begruessung-ipad.png' });
      await day.getByRole('button', { name: 'Los geht’s' }).click();
      await expect(day.locator('.kid-welcome')).toHaveCount(0);
      await expect(day.locator('.kid-goal')).toContainText('bis 2,50 €');
      await expect(day.locator('.kid-rank, .kid-stars, .kid-card')).toHaveCount(0); // keine Stufen, Sterne, Bildkarten
      await expect(day.getByRole('button', { name: /Belohnungen/ })).toHaveCount(0);
      expect(await day.ariaSnapshot()).toMatch(/Wochenziel: Du hast/);
      const before = (await starsOf(page, name)).week;
      const goal = day.locator('.kid-goal b');
      const label = (await day.locator('.kid-row:not(.done)').first().getAttribute('aria-label'))!;
      const open = day.getByRole('button', { name: label, exact: true });
      expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(60);
      await open.click();
      await expect(open).toHaveAttribute('aria-pressed', 'true');
      await expect(goal).toContainText(`${before + 1} von`); // zählt zum Ziel
      await expect(day.locator('.kid-fly')).toHaveCount(0); // kein einzelner Stern
      await page.screenshot({ path: 'test-results/liste-ipad.png' });
      await page.waitForTimeout(600); // Doppel-Tipp-Schutz (500 ms) abwarten
      await open.click(); // dieselbe Zeile wieder öffnen
      await expect(goal).toContainText(`${before} von`);
      await day.getByRole('button', { name: 'Schließen' }).click();
      await col.getByRole('button', { name: 'Mein Tag' }).click();
      await expect(day.locator('.kid-row').first()).toBeVisible();
      await expect(day.locator('.kid-welcome')).toHaveCount(0); // nur einmal
      await day.getByRole('button', { name: 'Schließen' }).click();
      // zurück zu Bildern und wieder zur Liste: das Ziel samt Taschengeld gilt weiter
      const again = (await viewCard(page)).getByRole('group', { name: `Ansicht für ${name}` });
      await again.getByRole('radio', { name: 'Bilder' }).click();
      await expect(card.getByLabel(`Taschengeld für ${name}`)).toHaveCount(0);
      await again.getByRole('radio', { name: 'Liste' }).click();
      await expect(card.getByLabel(`Taschengeld für ${name}`)).toHaveValue('2,50');
    } finally {
      await putTodos(page, { weekGoals: {}, kidViews: {} });
    }
  });

  test('Ansicht „Liste“ passt aufs Wand-iPad und aufs iPhone; ohne Stern steht unter „Sitzt schon“', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 748 });
    const { name } = await firstKid(page);
    await page.evaluate(async (n) => {
      const ms = (await fetch('/api/members').then((r) => r.json())) as { id: string; name: string }[];
      const id = ms.find((m) => m.name === n)!.id;
      const send = (path: string, method: string, body: unknown) =>
        fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      await send('/settings', 'PUT', { todos: { kidViews: { [id]: { view: 'list' } } } });
      for (const [title, extra] of [
        ['Donaudampfschifffahrtsgesellschaftskapitänsmütze aufräumen und danach Klavier üben', {}],
        ['Bett machen', { noStar: true }],
      ] as const)
        await send('/todos', 'POST', { title, list: 'chores', memberId: id, repeat: 'daily', ...extra });
    }, name);
    try {
      const { col } = await firstKid(page);
      await col.getByRole('button', { name: 'Mein Tag' }).click();
      const day = page.getByRole('dialog', { name: /Mein Tag/ });
      const calm = day.locator('section', { has: page.getByRole('heading', { name: 'Sitzt schon' }) });
      await expect(calm.locator('.kid-row')).toHaveText(['Bett machen']);
      for (const size of [{ width: 1024, height: 748 }, IPHONE]) {
        await page.setViewportSize(size);
        const wide = await day.evaluate(
          (d) => [...d.querySelectorAll('.kid-row, .kid-goal')].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        );
        expect(wide).toBe(0);
        expect(await day.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
        await page.screenshot({ path: `test-results/liste-${size.width}.png` });
      }
    } finally {
      await putTodos(page, { weekGoals: {}, kidViews: {} });
    }
  });

  test('Sitzende Routine ist in der Liste eine Zeile: ein Tipp hakt alles ab, noch einer öffnet alles', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { name } = await firstKid(page);
    const made = await page.evaluate(async (n) => {
      const ms = (await fetch('/api/members').then((r) => r.json())) as { id: string; name: string }[];
      const id = ms.find((m) => m.name === n)!.id;
      const send = (path: string, method: string, body?: unknown) =>
        fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
      // eigene Routine ohne Uhrzeit, damit der Test zu jeder Zeit alles sieht
      const { todos } = await send('/settings', 'GET');
      await send('/settings', 'PUT', {
        todos: { kidViews: { [id]: { view: 'list' } }, routines: [...todos.routines, { id: 'sport', name: 'Sportrunde', icon: '🏃' }] },
      });
      for (const title of ['Dehnen', 'Seil springen', 'Matte wegräumen'])
        await send('/todos', 'POST', { title, list: 'chores', memberId: id, repeat: 'daily', noStar: true, routine: 'sport' });
      return todos.routines;
    }, name);
    try {
      const { col } = await firstKid(page);
      await col.getByRole('button', { name: 'Mein Tag' }).click();
      const day = page.getByRole('dialog', { name: /Mein Tag/ });
      const row = day.getByRole('button', { name: /^Sportrunde: / });
      await expect(row).toHaveAttribute('aria-pressed', 'false');
      await expect(row).toContainText('Dehnen, Seil springen, Matte wegräumen');
      await expect(day.getByRole('button', { name: /^Dehnen/ })).toHaveCount(0);
      const done = () =>
        page.evaluate(() =>
          fetch('/api/todos')
            .then((r) => r.json())
            .then((l: { routine?: string; done: boolean }[]) => l.filter((t) => t.routine === 'sport' && t.done).length),
        );
      await row.click();
      await expect(row).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(done).toBe(3);
      await page.screenshot({ path: 'test-results/routine-sitzt-ipad.png' });
      await page.setViewportSize(IPHONE);
      expect(await row.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: 'test-results/routine-sitzt-iphone.png' });
      await page.waitForTimeout(600); // Doppel-Tipp-Schutz (500 ms) abwarten
      await row.click();
      await expect(row).toHaveAttribute('aria-pressed', 'false');
      await expect.poll(done).toBe(0);
    } finally {
      await putTodos(page, { kidViews: {}, routines: made });
    }
  });

  test('„Sitzt schon?“ schlägt Eltern vor, den Stern wegzulassen; Rückgängig lässt alles, wie es war', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { name } = await firstKid(page);
    const { id, memberId } = await page.evaluate(async (n) => {
      const ms = (await fetch('/api/members').then((r) => r.json())) as { id: string; name: string }[];
      const kid = ms.find((m) => m.name === n)!.id;
      const body = JSON.stringify({ title: 'Blumen gießen', list: 'chores', memberId: kid, repeat: 'daily' });
      const t = await fetch('/api/todos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).then((r) => r.json());
      return { id: t.id as string, memberId: kid };
    }, name);
    // Acht Wochen Protokoll gibt es im Test nicht: nur den Vorschlag vorgeben, die Antwort geht an den echten Server
    const answers: unknown[] = [];
    await page.route('**/api/todos/settled', (r) =>
      r.fulfill({ json: answers.length ? [] : [{ todoId: id, memberId, done: 52, due: 56 }] }),
    );
    page.on('request', (r) => {
      if (r.method() === 'PATCH' && r.url().endsWith(`/api/todos/${id}`)) answers.push(r.postDataJSON());
    });
    await viewCard(page);
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Sitzt schon\?$/ }) });
    await expect(card).toContainText('an 52 von 56 Tagen geschafft');
    await page.screenshot({ path: 'test-results/sitzt-schon-ipad.png' });
    const without = card.getByRole('button', { name: '„Blumen gießen“ ohne Stern weiterführen' });
    await without.click();
    await expect(card).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(without).toBeVisible();
    expect(answers).toEqual([]); // nichts gespeichert
    await page.setViewportSize(IPHONE);
    expect(await card.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    // beide Antworten stehen auch schmal nebeneinander
    const practise = card.getByRole('button', { name: '„Blumen gießen“ weiter üben' });
    expect((await practise.boundingBox())!.y).toBe((await without.boundingBox())!.y);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/sitzt-schon-iphone.png' });
    await without.click();
    await expect.poll(() => answers, { timeout: 10_000 }).toEqual([{ noStar: true }]);
    await expect(card).toHaveCount(0);
  });

  test('Ab dem 8. Geburtstag schlägt Kompass einmal die Liste vor; „Nicht jetzt“ gilt für immer', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { name } = await firstKid(page);
    const birthday = (v: string) =>
      page.evaluate(
        async ({ n, v }) => {
          const ms = (await fetch('/api/members').then((r) => r.json())) as { id: string; name: string }[];
          await fetch(`/api/members/${ms.find((m) => m.name === n)!.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ birthday: v }),
          });
        },
        { n: name, v },
      );
    await birthday(`${now().getFullYear() - 9}-01-01`);
    try {
      const card = await viewCard(page);
      const hint = card.locator('.set-row', { hasText: `${name} ist schon ` });
      await expect(hint).toBeVisible();
      // Liste ausprobiert und bewusst zurück: auch das ist eine Antwort
      const pick = card.getByRole('group', { name: `Ansicht für ${name}` });
      await pick.getByRole('radio', { name: 'Liste' }).click();
      await expect(card.getByLabel(`Taschengeld für ${name}`)).toBeVisible();
      await pick.getByRole('radio', { name: 'Bilder' }).click();
      await expect(card.getByLabel(`Taschengeld für ${name}`)).toHaveCount(0);
      await expect(hint).toHaveCount(0);
      await putTodos(page, { kidViews: {} });
      await page.reload();
      await viewCard(page);
      await hint.getByRole('button', { name: 'Nicht jetzt' }).click();
      await expect(hint).toHaveCount(0);
      await page.reload();
      await viewCard(page);
      await expect(card.getByRole('group', { name: `Ansicht für ${name}` })).toBeVisible();
      await expect(hint).toHaveCount(0);
    } finally {
      await birthday('');
      await putTodos(page, { kidViews: {} });
    }
  });

  test('Ohne Stern weiterführen: freiwilliger Schalter beim Bearbeiten, Abhaken gibt dann keinen Stern', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { col, name } = await firstKid(page);
    await col.getByRole('button', { name: 'Aufgabe' }).click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Titel').fill('Hände waschen');
    const sw = dlg.getByRole('switch', { name: 'Ohne Stern weiterführen' });
    await expect(sw).toHaveAttribute('aria-checked', 'false'); // freiwillig: anfangs aus
    await sw.click();
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    const row = col.locator('.item', { hasText: 'Hände waschen' });
    await expect(row).toContainText('Ohne Stern');
    const before = await starsOf(page, name);
    await row.getByRole('button', { name: /“ erledigt$/ }).click();
    await expect(row).toHaveClass(/done/);
    expect(await starsOf(page, name)).toEqual(before);
    await page.evaluate(() =>
      fetch('/api/todos')
        .then((r) => r.json())
        .then((ts: { id: string; title: string }[]) =>
          Promise.all(ts.filter((t) => t.title === 'Hände waschen').map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' }))),
        ),
    );
  });

  test('Expedition: Weg zeigt das Stück bis zur nächsten Stufe; rechts blendet die Karte aus (es geht weiter)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const { col } = await firstKid(page);
    await col.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await day.locator('.kid-card:not(.done)').first().click(); // ein Stern
    await expect(day.locator('.kid-stars > span[aria-hidden]')).not.toHaveText('⭐ 0');
    await day.locator('.kid-rank').click();
    const map = page.getByRole('dialog', { name: 'Meine Expedition' });
    const part = map.locator('.rank-way path[pathLength]');
    await expect(part).toHaveCount(1);
    const share = Number((await part.getAttribute('stroke-dasharray'))!.split(' ')[0]);
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(1);
    expect(await map.locator('.rank-map').evaluate((e) => getComputedStyle(e).webkitMaskImage || getComputedStyle(e).maskImage)).toContain(
      'gradient',
    );
    await page.screenshot({ path: 'test-results/expedition-weg-ipad.png' });
  });
});
