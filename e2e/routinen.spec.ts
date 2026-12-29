// Routinen: Aufgaben der Abendroutine stehen nur von 18:00 bis 05:00 da, die der Morgenroutine bis 12:00; oben die Routine wählen zeigt sie auch sonst (blass).
import { test, expect, auth, IPAD, IPHONE, adminApi, freshData } from './helpers.ts';
import { now } from './clock.ts';

freshData();
const at = (h: number, m = 0) => new Date(now().setHours(h, m, 0, 0));
const TITLE = 'Schlafanzug anziehen';

test.describe('Routinen', () => {
  test.use({ storageState: auth('admin') });
  let id = '';
  test.beforeAll(async () => {
    id = (
      (await adminApi('/todos', { title: TITLE, list: 'chores', memberId: null, repeat: 'daily', routine: 'evening' })) as { id: string }
    ).id;
  });
  test.afterAll(async () => {
    await adminApi(`/todos/${id}`, undefined, 'DELETE');
  });

  for (const [name, size] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`${name}: tagsüber nur Hinweis, Antippen zeigt die Abendroutine, ab 18 Uhr und nachts ist sie da`, async ({ page }, info) => {
      await page.setViewportSize(size);
      await page.clock.setFixedTime(at(10));
      await page.goto('/#/chores');
      const item = page.locator('.item', { hasText: TITLE });
      const hint = page.getByRole('button', { name: /Abendroutine ab 18:00 · 1 Aufgabe/ });
      await expect(hint).toBeVisible();
      await expect(item).toHaveCount(0);
      await page.screenshot({ path: info.outputPath(`vorher-${name}.png`) });
      await hint.click();
      await expect(page.getByRole('radio', { name: 'Abendroutine' })).toHaveAttribute('aria-checked', 'true');
      await expect(item).toHaveClass(/later/);
      await expect(item).toContainText('ab 18:00');
      // noch nicht dran: nicht abhakbar (sonst öffnete sie um 18:00 wieder, ohne neuen Stern)
      await expect(item.getByRole('button', { name: 'Erst ab 18:00' })).toBeDisabled();
      await page.screenshot({ path: info.outputPath(`gewaehlt-${name}.png`) });
      await page.getByRole('radio', { name: 'Alle' }).click();
      await expect(item).toHaveCount(0);

      await page.clock.setFixedTime(at(18, 30));
      await page.reload();
      await expect(item).toBeVisible();
      await expect(item).not.toHaveClass(/later/);
      await expect(item.getByRole('button', { name: /“ erledigt$/ })).toBeEnabled();
      await expect(item).toContainText('Abendroutine');
      await expect(hint).toHaveCount(0);
      await expect(page.getByRole('radiogroup', { name: 'Routine' })).toBeVisible();
      // nachts (vor 05:00) noch die Abendroutine – sie endet erst, wenn die Morgenroutine beginnt
      await page.clock.setFixedTime(at(2));
      await page.reload();
      await expect(item).toBeVisible();
      await page.clock.setFixedTime(at(18, 30));
      await page.reload();
      // Bearbeiten: Routine ist gewählt
      await item.getByRole('button', { name: `„${TITLE}“ bearbeiten` }).click();
      await expect(page.getByRole('button', { name: /^Abendroutine/ })).toHaveAttribute('aria-pressed', 'true');
      await page.screenshot({ path: info.outputPath(`bearbeiten-${name}.png`) });
    });
  }

  test('Vorlage in gewählter Routine landet in dieser Routine', async ({ page }, info) => {
    await page.setViewportSize(IPAD);
    await page.clock.setFixedTime(at(10));
    await page.goto('/#/chores');
    await page.getByRole('button', { name: /Abendroutine ab 18:00/ }).click();
    await expect(page.getByRole('radio', { name: 'Abendroutine' })).toHaveAttribute('aria-checked', 'true');
    const col = page.locator('.board > .card').first();
    await col.getByRole('button', { name: 'Vorlagen' }).click();
    const pick = page.getByRole('dialog').filter({ hasText: 'Vorlagen für' });
    await expect(pick).toContainText('· Abendroutine');
    await pick.getByRole('button', { name: 'Zimmer aufräumen hinzufügen' }).click();
    await expect(pick.getByRole('button', { name: 'Zimmer aufräumen (schon da)' })).toBeDisabled();
    await page.screenshot({ path: info.outputPath('vorlagen-abend.png') });
    await pick.getByRole('button', { name: 'Schließen' }).click();
    // bleibt in der gewählten Routine sichtbar (vorher nur unter „Alle“)
    await expect(col.locator('.item', { hasText: 'Zimmer aufräumen' })).toBeVisible();
    // neue Aufgabe in der Abendroutine (eine gleichnamige ohne Routine aus den Testdaten bleibt unberührt)
    const made = await page.evaluate(() =>
      fetch('/api/todos')
        .then((r) => r.json())
        .then((ts: { id: string; title: string; routine?: string | null }[]) =>
          ts.filter((t) => t.title === 'Zimmer aufräumen' && t.routine === 'evening'),
        ),
    );
    expect(made).toHaveLength(1);
    await adminApi(`/todos/${made[0]!.id}`, undefined, 'DELETE');
  });

  test('Morgenroutine endet um 12:00: vormittags da, nachmittags still weg', async ({ page }) => {
    const m = (await adminApi('/todos', {
      title: 'Anziehen (Test)',
      list: 'chores',
      memberId: null,
      repeat: 'daily',
      routine: 'morning',
    })) as { id: string };
    try {
      await page.setViewportSize(IPAD);
      const item = page.locator('.item', { hasText: 'Anziehen (Test)' });
      await page.clock.setFixedTime(at(11, 30));
      await page.goto('/#/chores');
      await expect(item).toBeVisible();
      await page.clock.setFixedTime(at(14));
      await page.reload();
      await expect(page.locator('.item', { hasText: 'Staubsaugen' }).first()).toBeVisible(); // Tafel geladen
      await expect(item).toHaveCount(0);
    } finally {
      await adminApi(`/todos/${m.id}`, undefined, 'DELETE');
    }
  });

  test('Einstellungen → Aufgaben: Routinen mit Uhrzeit', async ({ page }, info) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Aufgaben' }).click();
    await expect(page.getByLabel('Name der Routine')).toHaveCount(2);
    await expect(page.getByLabel('Name der Routine „Abendroutine“')).toHaveValue('Abendroutine'); // jede Zeile eigener Name
    await expect(page.getByLabel('Abendroutine ab')).toHaveValue('18:00');
    await expect(page.getByLabel('Morgenroutine bis')).toHaveValue('12:00');
    // ohne eigenes Ende: dieselbe Auswahl, zeigt das Ende durch die nächste Routine
    await expect(page.getByLabel('Abendroutine bis')).toHaveValue('');
    await expect(page.getByLabel('Abendroutine bis').locator('option:checked')).toHaveText('05:00');
    // beide Zeilen gleich aufgebaut: Namensfelder gleich breit
    const widths = await page
      .getByLabel('Name der Routine')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
    expect(new Set(widths).size).toBe(1);
    await page.getByLabel('Abendroutine bis').selectOption('21:30');
    await expect(page.getByLabel('Abendroutine bis')).toHaveValue('21:30');
    await page.getByLabel('Abendroutine bis').selectOption('');
    await page.locator('.card', { hasText: 'Routinen' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('einstellungen.png') });
  });
});
