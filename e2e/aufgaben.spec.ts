// Aufgaben & Listen: Spalten je Person, Rückgängig, „Mein Tag“, Vorlagen, Stufen.
import {
  adminApi,
  swipeLeft,
  test,
  expect,
  auth,
  IPAD,
  IPHONE,
  freshData,
  noon,
  trackFetches,
  fetchCount,
  preparePage,
} from './helpers.ts';
import { UNDO_MS } from '../src/lib/undo.ts';
import { now } from './clock.ts';

freshData();

test.describe('Aufgaben & Listen', () => {
  test.use({ storageState: auth('admin') });

  test('Listen: Einkauf nur mit eingeschalteter Einkaufsliste', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    await expect(page.locator('.card h2', { hasText: 'To-Do' })).toBeVisible();
    await expect(page.locator('.card h2', { hasText: 'Einkauf' })).toHaveCount(0);
    await page.getByLabel('Neu', { exact: true }).click();
    await expect(page.locator('.menu-item', { hasText: 'Einkauf' })).toHaveCount(0);
  });

  test('Listen: To-Do füllt die Breite, mit Einkauf je die Hälfte', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    const board = (await page.locator('.board').boundingBox())!;
    const todo = page.locator('.board > .card', { has: page.locator('h2', { hasText: 'To-Do' }) });
    expect((await todo.boundingBox())!.width).toBeGreaterThan(board.width - 2);
    const setShopping = (on: boolean) =>
      page.evaluate(
        (v) =>
          fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ features: { shopping: v } }),
          }),
        on,
      ); // Einkaufsliste: eigener Schalter
    await setShopping(true);
    try {
      await page.reload();
      await expect(page.locator('.card h2', { hasText: 'Einkauf' })).toBeVisible();
      const [a, b] = await page.locator('.board > .card').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
      expect(Math.abs(a! - b!)).toBeLessThan(2);
      expect(a).toBeGreaterThan(board.width / 2 - 12);
    } finally {
      await setShopping(false);
    }
  });

  test('nach dem Tippen rutscht die hochgeschobene Seite wieder an ihren Platz', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    const field = page.locator('.addbar input').first();
    await field.click();
    // wie iPadOS: Seite um 55 Punkte hochschieben (im Testbrowser gibt es keine Bildschirmtastatur)
    await page.evaluate(() => {
      document.documentElement.style.height = 'calc(100% + 55px)';
      window.scrollTo(0, 55);
    });
    expect(await page.evaluate(() => scrollY)).toBe(55);
    await field.blur();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  });

  test('Listen: ein To-Do für mehrere Personen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    const names = await page.evaluate(async () => {
      await fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Keller aufräumen', list: 'todo', memberId: null }),
      });
      return ((await (await fetch('/api/members')).json()) as { name: string }[]).slice(0, 2).map((m) => m.name);
    });
    expect(names).toHaveLength(2);
    await page.reload();
    await page.getByRole('button', { name: '„Keller aufräumen“ bearbeiten' }).click();
    const modal = page.locator('.modal');
    for (const n of names) await modal.getByRole('button', { name: n, exact: true }).click();
    await modal.getByRole('button', { name: 'Speichern' }).click();
    const row = page.locator('.item', { hasText: 'Keller aufräumen' });
    await expect(row.locator('.who')).toContainText(names.join(', '));
    await page.reload();
    await expect(row.locator('.who')).toContainText(names.join(', '));
    await expect(row.locator('.who .avatar')).toHaveCount(2);
    // Kreis in der Familienfarbe, nicht nur in der Farbe der ersten Person
    expect(await row.evaluate((e) => e.getAttribute('style'))).toContain('--c: var(--family)');
    await page.screenshot({ path: 'test-results/todo-mehrere-ipad.png' });
  });

  test('Aufgaben am iPad: alle Spalten sichtbar, ohne seitliches Scrollen', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const board = page.locator('.board');
    await expect(board.locator('.card').first()).toBeVisible();
    const [sw, cw] = await board.evaluate((b) => [b.scrollWidth, b.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw);
    // „+ Aufgabe“ unten in allen Spalten auf einer Höhe – auch in Kinder-Spalten mit „Mein Tag“
    const ys = await board.locator('.col-foot .add-todo').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(ys.length).toBeGreaterThan(1);
    expect(new Set(ys).size).toBe(1);
    await page.screenshot({ path: 'test-results/aufgaben-spalten-ipad.png' });
  });

  test(
    'Aufgaben am iPad: „+ Aufgabe“ und „Vorlagen“ in einer Zeile; lange Spalte blendet unten aus, bis man hinunterscrollt',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPAD);
      await page.goto('/#/chores');
      const col = page.locator('.board > .card').first();
      const add = col.locator('.col-foot .add-todo');
      const tpl = col.getByRole('button', { name: 'Vorlagen' }); // nur Symbol, Name bleibt für VoiceOver
      await expect(tpl).toBeVisible();
      const [a, t] = [(await add.boundingBox())!, (await tpl.boundingBox())!];
      expect(Math.abs(a.y - t.y)).toBeLessThan(2);
      expect(t.width).toBeGreaterThanOrEqual(44);
      const scroll = col.locator('.scroll');
      await expect(scroll).not.toHaveClass(/sh-down/);
      const ids = await page.evaluate(async () => {
        const ms = (await fetch('/api/members').then((r) => r.json())) as { id: string }[];
        const out: string[] = [];
        for (let i = 1; i <= 10; i++) {
          const r = await fetch('/api/todos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: `Lange Spalte ${i}`, list: 'chores', memberId: ms[0]!.id, repeat: 'none' }),
          });
          out.push((await r.json()).id as string);
        }
        return out;
      });
      await expect(scroll).toHaveClass(/sh-down/);
      // kleiner Pfeil unten in der Spalte, Tippfläche 44 px
      const mark = page.locator('.sh-mark');
      await expect(mark).toHaveCount(1);
      expect((await mark.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(
        await mark.evaluate(
          (m, s) => {
            const a = m.getBoundingClientRect();
            const b = s!.getBoundingClientRect();
            return a.top > b.top && a.bottom <= b.bottom + 1;
          },
          await scroll.elementHandle(),
        ),
      ).toBe(true);
      await page.screenshot({ path: 'test-results/aufgaben-lange-spalte-ipad.png' });
      // Antippen scrollt ein Stück weiter
      await mark.click();
      await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
      await scroll.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(scroll).not.toHaveClass(/sh-down/);
      await expect(scroll).toHaveClass(/sh-up/); // nach dem Hinunterscrollen blendet oben aus
      await expect(mark).toHaveCount(0);
      await page.evaluate((list) => Promise.all(list.map((id) => fetch(`/api/todos/${id}`, { method: 'DELETE' }))), ids);
    },
  );

  test('Aufgaben aufgeräumt: kein Mülleimer je Zeile, „Mein Tag“ mit Text und Namen, „+ Aufgabe“ legt für die Spalte an', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    await expect(page.locator('.item').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /löschen$/ })).toHaveCount(0);
    const kidCol = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
    const kid = await kidCol.locator('h2').innerText();
    const icon = kidCol.getByRole('button', { name: 'Mein Tag' });
    await expect(icon).toContainText('Mein Tag'); // kurzer sichtbarer Text (Audit F5)
    await expect(icon).toHaveAccessibleName(`Mein Tag – ${kid}`); // VoiceOver: welche Spalte
    const box = (await icon.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await kidCol.getByRole('button', { name: 'Aufgabe' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByRole('button', { name: kid, pressed: true })).toBeVisible(); // Person der Spalte vorgewählt
    await dlg.getByLabel('Titel').fill('Plus-Test');
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await expect(kidCol.locator('.item', { hasText: 'Plus-Test' })).toBeVisible();
  });

  test(
    'Rückgängig: Aufgabe kommt mit Erledigt-Status zurück; ohne Rückgängig wird nach 6 s gelöscht',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPAD);
      await page.addInitScript(() => {
        const w = window as unknown as { said: string[] };
        w.said = [];
        document.ariaNotify = (t: string) => {
          w.said.push(t);
        };
      });
      await adminApi('/todos', { title: 'Undo-Test', list: 'chores', memberId: null, repeat: 'none' });
      await page.goto('/#/chores');
      const row = page.locator('.item', { hasText: 'Undo-Test' });
      await row.getByRole('button', { name: /“ erledigt$/ }).click();
      await expect(row).toHaveClass(/done/);
      await swipeLeft(page, row); // nach links wischen = löschen
      await expect(row).toHaveCount(0);
      // VoiceOver: Meldung samt „Rückgängig“ wird über ariaNotify angesagt (nicht über eine erst entstehende Live-Region)
      await expect
        .poll(() => page.evaluate(() => (window as unknown as { said?: string[] }).said ?? []))
        .toContainEqual(expect.stringMatching(/Undo-Test.*gelöscht\. Rückgängig möglich\./));
      await page.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(row).toHaveClass(/done/); // gleicher Eintrag, nicht neu angelegt
      const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/todos/'), { timeout: 10_000 });
      // auch im Bearbeiten-Fenster: „Löschen“
      await row.getByRole('button', { name: '„Undo-Test“ bearbeiten' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
      expect((await gone).ok()).toBe(true);
      await page.reload();
      await expect(page.locator('.item', { hasText: 'Undo-Test' })).toHaveCount(0);
    },
  );

  test('Aufgabe antippen ⇒ bearbeiten; wöchentliche Erinnerung mit Wochentag und Uhrzeit', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await adminApi('/todos', { title: 'Tonne raus', list: 'chores', memberId: null, repeat: 'weekly' });
    await page.goto('/#/chores');
    await page.getByRole('button', { name: '„Tonne raus“ bearbeiten' }).first().click();
    const modal = page.locator('.modal');
    await modal.getByRole('switch', { name: 'Erinnerung aufs Handy' }).click();
    await modal.getByRole('radio', { name: 'Di' }).click();
    await modal.getByLabel('Erinnerung um').fill('19:30');
    await page.screenshot({ path: 'test-results/aufgabe-erinnern-iphone.png' });
    await modal.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.item', { hasText: 'Tonne raus' }).first()).toContainText('Di 19:30');
    await page.reload();
    await expect(page.locator('.item', { hasText: 'Tonne raus' }).first()).toContainText('Di 19:30');
  });

  test('Aufgaben am iPhone: Einträge sichtbar, Spalten überlappen nicht', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/chores');
    await expect(page.locator('.board .item').first()).toBeVisible();
    const boxes = await page
      .locator('.board > .card')
      .evaluateAll((cs) => cs.map((c) => c.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]![0]).toBeGreaterThanOrEqual(boxes[i - 1]![1]!);
    const h = await page
      .locator('.board .card .scroll')
      .first()
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThan(40);
    await page.screenshot({ path: 'test-results/aufgaben-iphone.png' });
  });

  test('„Mein Tag“ fürs Kind: Bildkarten abhaken gibt Sterne', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const kidCol = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
    await expect(kidCol).toBeVisible();
    await kidCol.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day).toBeVisible();
    const before = Number((await day.locator('.kid-stars').textContent())!.match(/\d+/)![0]);
    // VoiceOver: ganze Sätze, keine Zeichen wie „⭐“/„🎉“ (würden als „weißer mittelgroßer Stern“ vorgelesen)
    const spoken = await day.ariaSnapshot();
    expect(spoken).toMatch(/Du hast (einen Stern|[a-zäöüß]+ Sterne)/); // Zahlen als Wörter (Apple sagt bei Ziffern sonst „Homograph“)
    expect(spoken).not.toMatch(/⭐|🎉|🌙/);
    expect(spoken).not.toMatch(/Du hast \d/);
    const card = day.locator('.kid-card:not(.done)').first();
    const label = (await card.getAttribute('aria-label'))!;
    await card.click();
    // Haken wird gezeichnet; die Zahl steigt, wenn der Stern oben ist
    const tick = day.getByRole('button', { name: label, exact: true }).locator('.kid-tick path');
    await expect(tick).toHaveCSS('animation-name', 'kid-draw');
    await expect(day.locator('.kid-stars')).toContainText(String(before + 1));
    await page.waitForTimeout(950);
    await page.screenshot({ path: 'test-results/mein-tag-ipad.png' });
    expect(
      await day
        .locator('.kid-card.done')
        .first()
        .evaluate((e) => getComputedStyle(e).boxShadow),
    ).toContain('inset'); // erledigt: Rand bleibt
    await day.locator('.kid-card.done').first().click(); // zurück, damit andere Tests den Stand behalten
    await expect(day.locator('.kid-stars')).toContainText(String(before));
    await day.getByRole('button', { name: 'Schließen' }).click();
    await expect(day).toHaveCount(0);
  });

  test('Vorlagen: mit einem Tipp auf die Tafel und in „Mein Tag“; abschaltbar', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const kidCol = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
    await kidCol.getByRole('button', { name: 'Vorlagen' }).click();
    const pick = page.getByRole('dialog').filter({ hasText: 'Vorlagen für' });
    await expect(pick.locator('h4').first()).toHaveText('Für Kinder'); // Kind: Kinder-Vorlagen zuerst
    // Doppeltippen (Kinder!) legt nur eine Aufgabe an
    await expect(pick.getByRole('button', { name: 'Duschen hinzufügen' })).toBeVisible(); // neue Vorlagen
    await expect(pick.locator('.tpl')).not.toContainText(/täglich|wöchentlich|monatlich/i); // keine feste Wiederholung an den Vorlagen
    await expect(pick.getByRole('button', { name: 'Täglich', pressed: true })).toBeVisible(); // Vorgabe
    await pick.getByRole('button', { name: 'Wöchentlich' }).click(); // Person wählt selbst
    await pick.getByRole('button', { name: 'Haustier füttern hinzufügen' }).dblclick();
    await expect(pick.getByRole('button', { name: 'Haustier füttern (schon da)' })).toBeDisabled();
    await expect
      .poll(() =>
        page.evaluate(() =>
          fetch('/api/todos')
            .then((r) => r.json())
            .then((ts: { title: string }[]) => ts.filter((t) => t.title === 'Haustier füttern').length),
        ),
      )
      .toBe(1);
    expect(
      await page.evaluate(() =>
        fetch('/api/todos')
          .then((r) => r.json())
          .then((ts: { title: string; repeat: string }[]) => ts.find((t) => t.title === 'Haustier füttern')?.repeat),
      ),
    ).toBe('weekly');
    await page.screenshot({ path: 'test-results/vorlagen-ipad.png' });
    await pick.getByRole('button', { name: 'Schließen' }).click();
    await expect(kidCol.locator('.scroll')).toContainText('Haustier füttern');
    // aus „Mein Tag“ heraus
    await kidCol.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await day.getByRole('button', { name: 'Aufgabe dazunehmen' }).click();
    await page.getByRole('button', { name: 'Lesen hinzufügen' }).click();
    await page.keyboard.press('Escape'); // schließt nur die Vorlagen
    await expect(day.locator('.kid-card', { hasText: 'Lesen' })).toBeVisible();
    await expect(day.locator('.kid-card', { hasText: 'Haustier füttern' })).toBeVisible();
    await day.getByRole('button', { name: 'Schließen' }).click();
    // aufräumen
    await page.evaluate(() =>
      fetch('/api/todos')
        .then((r) => r.json())
        .then((ts: { id: string; title: string }[]) =>
          Promise.all(
            ts.filter((t) => ['Lesen', 'Haustier füttern'].includes(t.title)).map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' })),
          ),
        ),
    );
    // abschalten ⇒ Knopf weg
    const set = (v: boolean) =>
      page.evaluate(
        (on) =>
          fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ todos: { templates: on } }),
          }),
        v,
      );
    await set(false);
    try {
      await page.reload();
      await expect(page.locator('.board > .card').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Vorlagen' })).toHaveCount(0);
    } finally {
      await set(true);
    }
  });

  test('Sterne auf 0: Eltern setzen in Einstellungen → Kinder neu an, mit Rückgängig', async ({ page }) => {
    await page.clock.install({ time: noon() }); // Frist für „Rückgängig“ vorspulen statt 6,5 s zu warten
    await trackFetches(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    // einen Stern geben: Aufgabe „Duschen“ (neue Vorlage) für die erste Person anlegen und abhaken
    const id = await page.evaluate(async () => {
      const [m] = (await fetch('/api/members').then((r) => r.json())) as { id: string }[];
      const t = (await fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Duschen', list: 'chores', memberId: m!.id, repeat: 'daily' }),
      }).then((r) => r.json())) as { id: string };
      await fetch(`/api/todos/${t.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true }),
      });
      return m!.id;
    });
    const total = () =>
      page.evaluate(
        (m) =>
          fetch('/api/todos/stars')
            .then((r) => r.json())
            .then((s: Record<string, { total: number }>) => s[m]!.total),
        id,
      );
    expect(await total()).toBeGreaterThan(0);
    await page.reload();
    await page.locator('.tab', { hasText: 'Kinder' }).click();
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Sterne$/ }) });
    await expect(card).toBeVisible();
    await page.screenshot({ path: 'test-results/sterne-null-ipad.png' });
    const reset = card.getByRole('button', { name: 'Auf 0 setzen' }).first();
    await reset.click();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await page.clock.runFor(UNDO_MS + 500);
    expect(await fetchCount(page, /^POST .*\/reset$/), 'Rückgängig: kein Zurücksetzen abgeschickt').toBe(0);
    expect(await total()).toBeGreaterThan(0); // Rückgängig: nichts verloren
    await reset.click();
    await page.clock.runFor(UNDO_MS + 500);
    expect(await fetchCount(page, /^POST .*\/reset$/)).toBe(1);
    await expect.poll(total).toBe(0);
    await expect(card).toHaveCount(0); // ohne Sterne kein Eintrag mehr
    await page.evaluate(() =>
      fetch('/api/todos')
        .then((r) => r.json())
        .then((ts: { id: string; title: string }[]) =>
          Promise.all(ts.filter((t) => t.title === 'Duschen').map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' }))),
        ),
    );
  });

  test('Stufen: Fortschritt bei „Mein Tag“, Feier bei der Beförderung – einmal für alle Geräte', async ({ page, browser }) => {
    await page.setViewportSize(IPAD);
    // Sternzahl vorgeben: 9 insgesamt, nach dem Abhaken 10 ⇒ „Wanderer“
    let total = 9;
    await page.route('**/api/todos/stars', async (r) => {
      const real = (await (await r.fetch()).json()) as Record<string, { week: number; total: number }>;
      await r.fulfill({ json: Object.fromEntries(Object.entries(real).map(([id, v]) => [id, { ...v, total }])) });
    });
    await page.goto('/#/chores');
    const kidCol = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
    await kidCol.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day.locator('.kid-rank')).toContainText('Entdecker');
    await expect(day.locator('.sub').first()).toHaveText(/^(Noch \d+ Aufgaben?|Alles geschafft!.*|Heute nichts zu tun)$/); // nicht mehr „Noch 5 von 5“
    await expect(day.locator('.kid-rank')).toContainText('Noch 1 ⭐ bis 🥾 Wanderer');
    await expect(page.locator('.kid-party')).toHaveCount(0); // Öffnen allein feiert nicht
    total = 10;
    await day.locator('.kid-card:not(.done)').first().click();
    const party = page.getByRole('button', { name: /Du bist jetzt Wanderer/ });
    await expect(party).toBeVisible();
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'test-results/befoerdert-ipad.png' });
    await party.click();
    await expect(day.locator('.kid-rank')).toContainText('Wanderer');
    await page.screenshot({ path: 'test-results/stufe-ipad.png' });
    // abhaken – öffnen – abhaken: keine zweite Feier
    total = 9;
    await day.locator('.kid-card.done').first().click();
    await expect(day.locator('.kid-rank')).toContainText('Entdecker');
    total = 10;
    await page.waitForTimeout(600); // bewusst erneut tippen – ein Doppel-Tipp (< 0,5 s) würde verschluckt
    await day.locator('.kid-card:not(.done)').first().click();
    await expect(day.locator('.kid-rank')).toContainText('Wanderer');
    await expect(page.locator('.kid-party')).toHaveCount(0);
    await page.waitForTimeout(600);
    await day.locator('.kid-card.done').first().click(); // zurück
    await day.getByRole('button', { name: 'Schließen' }).click();
    // zweites Gerät (anderer Browser): dieselbe Beförderung wird dort nicht noch einmal gefeiert
    const other = await browser.newContext({ storageState: auth('admin'), viewport: IPHONE, baseURL: test.info().project.use.baseURL });
    const p2 = await other.newPage();
    await preparePage(p2);
    let total2 = 9;
    await p2.route('**/api/todos/stars', async (r) => {
      const real = (await (await r.fetch()).json()) as Record<string, { week: number; total: number }>;
      await r.fulfill({ json: Object.fromEntries(Object.entries(real).map(([id, v]) => [id, { ...v, total: total2 }])) });
    });
    await p2.goto('/#/chores');
    await p2.getByRole('button', { name: 'Mein Tag' }).first().click();
    const day2 = p2.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day2.locator('.kid-rank')).toContainText('Entdecker');
    total2 = 10;
    await day2.locator('.kid-card:not(.done)').first().click();
    await expect(day2.locator('.kid-rank')).toContainText('Wanderer');
    await expect(p2.locator('.kid-party')).toHaveCount(0);
    await day2.locator('.kid-card.done').first().click();
    // noch laufende Sterne-Abfragen nicht mehr umleiten (sonst „Response has been disposed“ beim Schließen)
    await p2.unrouteAll({ behavior: 'ignoreErrors' });
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await other.close();
  });

  test('Rückgängig nach kurzem App-Wechsel: Aufgabe wird wiederhergestellt statt stiller Nichtreaktion', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await adminApi('/todos', { title: 'Spät-Undo', list: 'chores', memberId: null, repeat: 'none' });
    await page.goto('/#/chores');
    const row = page.locator('.item', { hasText: 'Spät-Undo' });
    await row.getByRole('button', { name: /“ erledigt$/ }).click();
    await swipeLeft(page, row);
    const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/todos/'));
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    });
    await gone;
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(row).toHaveCount(1);
    await expect(row).toHaveClass(/done/);
  });

  test('„Mein Tag“ zeigt wöchentliche Aufgaben nur an ihrem Wochentag', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const kidId = await page
      .locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) })
      .first()
      .evaluate(() =>
        fetch('/api/members')
          .then((r) => r.json())
          .then((ms: { id: string; parent?: boolean }[]) => ms.filter((m) => !m.parent).at(-1)!.id),
      );
    const wd = ((now().getDay() + 6) % 7) + 1; // 1 = Mo
    const mk = (title: string, weekday: number) =>
      page.evaluate(
        ({ title, weekday, kidId }) =>
          fetch('/api/todos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, list: 'chores', memberId: kidId, repeat: 'weekly', remind: { time: '18:00', weekday } }),
          }),
        { title, weekday, kidId },
      );
    await mk('Heute-Dran', wd);
    await mk('Anderer-Tag', (wd % 7) + 1);
    await page.reload();
    const col = page.locator('.board > .card', { hasText: 'Heute-Dran' });
    await col.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day.locator('.kid-card', { hasText: 'Heute-Dran' })).toHaveCount(1);
    await expect(day.locator('.kid-card', { hasText: 'Anderer-Tag' })).toHaveCount(0);
    await page.keyboard.press('Escape'); // schließt auch mit der Taste
    await expect(day).toHaveCount(0);
  });

  test('Aufgaben: Spalte „Alle“ in den Einstellungen abschaltbar', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Aufgaben' }).click();
    const sw = page.getByRole('switch', { name: 'Spalte „Alle“' });
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await sw.click();
    await expect(page.locator('.set-row', { hasText: 'Spalte „Alle“' })).toContainText('ausgeblendet');
    await page.screenshot({ path: 'test-results/einstellungen-aufgaben.png' });
    await page.goto('/#/chores');
    await expect(page.locator('.board > .card h2', { hasText: /^Alle$/ })).toHaveCount(0);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Aufgaben' }).click();
    await page.getByRole('switch', { name: 'Spalte „Alle“' }).click();
    await page.goto('/#/chores');
    await expect(page.locator('.board > .card h2', { hasText: /^Alle$/ })).toHaveCount(1);
  });

  test('Personenfarbe: Aufgabenring, Haken und „Alles erledigt“ einer Spalte in derselben Farbe, Profilring 3 px', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    // alle Aufgaben der ersten Person erledigt (eigene dazu, damit die Spalte nicht leer ist)
    const name = await page.evaluate(async () => {
      const [m] = (await fetch('/api/members').then((r) => r.json())) as { id: string; name: string }[];
      await fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Farbtest', list: 'chores', memberId: m!.id, repeat: 'none' }),
      });
      const ts = (await fetch('/api/todos').then((r) => r.json())) as {
        id: string;
        list: string;
        memberId: string | null;
        done: boolean;
      }[];
      await Promise.all(
        ts
          .filter((t) => t.list === 'chores' && t.memberId === m!.id && !t.done)
          .map((t) =>
            fetch(`/api/todos/${t.id}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ done: true }),
            }),
          ),
      );
      return m!.name;
    });
    await page.reload();
    const card = page.locator('.board > .card', { has: page.locator('h2', { hasText: name }) });
    await expect(card).toHaveClass(/all-done/);
    const ring = await card
      .locator('.card-head svg.ring circle')
      .nth(1)
      .evaluate((e) => getComputedStyle(e).stroke);
    const check = await card
      .locator('.item.done .check')
      .first()
      .evaluate((e) => getComputedStyle(e).borderTopColor);
    const frame = await card.evaluate((e) => getComputedStyle(e).boxShadow);
    expect(check).toBe(ring);
    expect(frame).toContain(ring);
    // Profilring oben (Kopfzeile): 3 px in derselben Farbe
    const face = page.locator('.family-bar .fold-item .face').first();
    expect(await face.evaluate((e) => getComputedStyle(e).outlineWidth)).toBe('3px');
    expect(await face.evaluate((e) => getComputedStyle(e).outlineColor)).toBe(ring); // Kopfzeile = Aufgabenring
    await page.screenshot({ path: 'test-results/personenfarbe-ipad.png' });
    await page.setViewportSize(IPHONE);
    await page.screenshot({ path: 'test-results/personenfarbe-iphone.png' });
    await page.evaluate(() =>
      fetch('/api/todos')
        .then((r) => r.json())
        .then((ts: { id: string; title: string }[]) =>
          Promise.all(ts.filter((t) => t.title === 'Farbtest').map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' }))),
        ),
    );
  });
});
