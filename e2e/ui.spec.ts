// Was Screenshots bisher nur von Hand gezeigt haben, jetzt automatisch: Layout auf iPad/iPhone, Rechte, Rueckgaengig.
import { expect, test, type Page } from '@playwright/test';
import { createECDH, randomBytes } from 'node:crypto';
import { join } from 'node:path';

const auth = (who: 'admin' | 'wall') => join(import.meta.dirname, '.auth', `${who}.json`);
const IPAD = { width: 1180, height: 820 };
const IPAD_PORTRAIT = { width: 820, height: 1180 };
const IPHONE = { width: 390, height: 844 };

test.beforeEach(async ({ page }) => {
  await page.route('https://api.open-meteo.com/**', (r) => r.abort()); // kein Netz noetig
  // Ueberall dieselbe, breite Schrift (DejaVu Sans): ungünstigster Fall fürs Layout und
  // gleiche Ergebnisse lokal und in GitHub Actions (dort fehlen Apple-Schriften)
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = '* { font-family: "DejaVu Sans", sans-serif !important; }';
    document.head.appendChild(s);
  }));
});

async function chooseView(page: Page, name: string) {
  await page.getByLabel('Ansicht', { exact: true }).click();
  await page.locator('.menu-item', { hasText: name }).first().click();
}

/** Termin heute per API anlegen (aus der Seite heraus, damit Anmeldung und Herkunft stimmen) */
async function addEventToday(page: Page, title: string, h: number, m: number, minutes: number, memberIds: string[] = []) {
  await page.evaluate(({ title, h, m, minutes, memberIds }) => {
    const s = new Date(); s.setHours(h, m, 0, 0);
    return fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, start: s.toISOString(), end: new Date(+s + minutes * 60_000).toISOString(), allDay: false, memberIds }) });
  }, { title, h, m, minutes, memberIds });
}

/** Nichts ragt seitlich heraus, und die Pille des aktuellen Zeitraums ist ganz sichtbar */
async function expectTidyHeader(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const pill = page.locator('.pills .pill.on');
  await expect(pill).toBeVisible();
  const [box, row] = [await pill.boundingBox(), await page.locator('.pills').boundingBox()];
  expect(box!.x + box!.width).toBeLessThanOrEqual(row!.x + row!.width + 1);
  expect(box!.y).toBeLessThan(row!.y + row!.height);
}

test.describe('Eltern', () => {
  test.use({ storageState: auth('admin') });

  test('iPhone: Woche und 2 Wochen ohne abgeschnittene Kopfzeile', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await expectTidyHeader(page);
    await chooseView(page, '2 Wochen');
    await expectTidyHeader(page);
    await page.locator('.nav-btn', { hasText: 'Stundenplan' }).click();
    await expectTidyHeader(page);
  });

  test('Woche Mo–So ist die Startansicht', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.dayhead')).toHaveCount(7);
    await expect(page.locator('.dayhead').first()).toContainText('Mo');
    await expectTidyHeader(page);
  });

  for (const [name, size] of [['iPad quer', IPAD], ['iPad hochkant', IPAD_PORTRAIT], ['iPhone', IPHONE]] as const) {
    test(`Monat (${name}): Einträge bleiben in der Kachel, Rest als „+N“`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await chooseView(page, 'Monat');
      const today = page.locator('.mcell.today');
      await expect(today.locator('.mmore')).toBeVisible();
      const cell = (await today.boundingBox())!;
      for (const chip of await today.locator('.mchip').all()) {
        const b = (await chip.boundingBox())!;
        expect(b.y + b.height).toBeLessThanOrEqual(cell.y + cell.height + 1);
      }
      await expectTidyHeader(page);
    });
  }

  test('gemeinsame Termine zeigen alle Beteiligten (Woche und 2 Wochen)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const blk = page.locator('.adbar', { hasText: 'Gemeinsam' });
    await expect(blk.locator('.badges .avatar')).toHaveCount(2);
    await expect(blk.locator('.badges')).toHaveAttribute('aria-label', 'Nutzer 1, Nutzer 2');
    // Termine einer Person: nur Farbe, keine Gesichter (ruhiger)
    await expect(page.locator('.blk', { hasText: 'Termin 7' }).locator('.badges')).toHaveCount(0);
    await chooseView(page, '2 Wochen'); // grosse Kacheln: der volle Testtag zeigt dort mehrere Eintraege
    const today = page.locator('.mcell.today');
    await expect(today.locator('.mchip', { hasText: 'Gemeinsam' }).locator('.avatar')).toHaveCount(2);
    // Termine mit nur einer Person: Farbe genügt, keine Gesichter
    await expect(today.locator('.mchip', { hasText: 'Termin 7' }).locator('.avatar')).toHaveCount(0);
  });

  test('Logo führt zur Startansicht', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    await page.getByLabel('Startansicht').click();
    await expect(page).toHaveURL(/#\/calendar$/);
    await expect(page.locator('.dayhead')).toHaveCount(7);
  });

  test('Einstellungen: Reiter alphabetisch, je ein Wort; Kalender-Konten unter „Familie“, Anzeige/Feiertage unter „Kalender“', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await expect(page.locator('.tabs .tab').first()).toBeVisible();
    const labels = (await page.locator('.tabs .tab').allInnerTexts()).map((t) => t.trim());
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'de')));
    expect(labels).toEqual(expect.arrayContaining(['Allgemein', 'Aufgaben', 'Familie', 'Kalender', 'Stundenplan']));
    for (const l of labels) expect(l, 'Reiter haben genau ein Wort').toMatch(/^\S+$/);
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await expect(page.locator('.card h2', { hasText: 'Kalender für die ganze Familie' })).toBeVisible();
    await page.locator('.tab', { hasText: 'Kalender' }).click();
    await expect(page.locator('.card h2', { hasText: 'Feiertage & Schulferien' })).toBeVisible();
  });

  test('Beispieldaten lassen sich unter „Familie“ ausschalten', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    const demo = page.locator('.cal-acc', { hasText: 'Beispieldaten' });
    await expect(demo.getByRole('switch')).toBeVisible();
  });

  test('„Essen“ ist ausgeblendet, solange der Essensplaner aus ist', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    await expect(page.locator('.nav-btn', { hasText: 'Essen' })).toHaveCount(0);
  });

  test('Gmail ohne Server-Zugang: direkt zum Google-Link (nur lesen), Anleitung klickbar', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 1/ }).click();
    await page.getByRole('button', { name: /Kalender verbinden/ }).first().click();
    await page.getByRole('button', { name: /Google \/ Gmail/ }).click();
    await expect(page.locator('.seg button.on')).toHaveText('Gmail / Google');
    await expect(page.getByRole('link', { name: 'calendar.google.com' })).toHaveAttribute('href', 'https://calendar.google.com');
  });

  test('Stundenplan als eigener Punkt in der Leiste, direkt unter Kalender', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    const nav = (await page.locator('.nav-btn:visible').allInnerTexts()).map((t) => t.trim());
    expect(nav.slice(0, 4)).toEqual(['Kalender', 'Stundenplan', 'Aufgaben', 'Listen']);
    await expect(page.getByLabel('Ansicht', { exact: true })).toBeVisible();
    await page.locator('.nav-btn', { hasText: 'Stundenplan' }).click();
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toBeVisible();
    await expect(page).toHaveURL(/#\/school$/);
    await expect(page.getByLabel('Ansicht', { exact: true })).toHaveCount(0); // Stundenplan blaettert nur wochenweise
  });

  test('Kopfzeile zeigt nur den aktuellen Zeitraum; Pfeile blättern', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const pill = page.locator('.pills .pill');
    await expect(pill).toHaveCount(1);
    const now = await pill.innerText();
    expect(now).toMatch(/^KW \d+ · /);
    await page.getByLabel('Weiter').click();
    await expect(pill).toHaveCount(1);
    await expect(pill).not.toHaveText(now);
    await page.getByLabel('Zurück').click();
    await expect(pill).toHaveText(now);
  });

  test('Stundenplan: kein „Weiteres Kind“; neuen Plan legt man bei der Person an', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Weiteres Kind|anlegen/ })).toHaveCount(0);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 3/ }).click();
    await expect(page.getByRole('link', { name: 'Stundenplan ansehen' })).toBeVisible();
    await page.getByRole('button', { name: /Nutzer 1/ }).click();
    await page.getByRole('link', { name: 'Stundenplan anlegen' }).click();
    await expect(page).toHaveURL(/#\/school$/);
    await expect(page.locator('.tt-name', { hasText: 'Stundenplan von Nutzer 1' })).toBeVisible();
  });

  test('Serie: Schalter „In den Schulferien pausieren“ erst bei Wiederholung', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.getByLabel('Neu', { exact: true }).click();
    await page.locator('.menu-item').first().click();
    await page.getByRole('button', { name: /Wiederholen, Ort, Notiz/ }).click();
    const pause = page.getByRole('switch', { name: 'In den Schulferien pausieren' });
    await expect(pause).toHaveCount(0);
    await page.locator('select').first().selectOption('weekly');
    await expect(pause).toBeVisible();
    const box = (await pause.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(24);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });

  test('Stundenplan: „Neuer Plan ab …“ verlangt ein Datum', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/school');
    await page.getByRole('button', { name: /Neuer Plan ab/ }).click();
    await expect(page.locator('.tt-name', { hasText: 'Neuer Stundenplan von Nutzer 3' })).toBeVisible();
    await expect(page.locator('.tt-cell.edit input').first()).toHaveValue('Mathe'); // Kopie des aktuellen Plans
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.note.err')).toHaveText(/ab wann/);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page.locator('.tt-cell', { hasText: 'Mathe' }).first()).toBeVisible();
  });

  test('Geburtsdatum an der Person zeigt das Alter', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 3/ }).click();
    const born = new Date().getFullYear() - 7;
    await page.getByLabel('Geburtstag', { exact: true }).fill(`${born}-01-01`);
    await page.getByLabel('Geburtstag', { exact: true }).blur();
    await expect(page.getByRole('button', { name: /Nutzer 3/ })).toContainText('7 Jahre');
  });

  test('Tagesansicht: ein Tag im Zeitraster, Pfeile blättern tageweise', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Tag');
    await expect(page.locator('.dayhead')).toHaveCount(1);
    const pill = page.locator('.pills .pill');
    const today = await pill.innerText();
    expect(today).toMatch(/(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag), \d+\. /);
    await page.getByLabel('Weiter').click();
    await expect(pill).not.toHaveText(today);
    await page.getByLabel('Zurück').click();
    await expect(pill).toHaveText(today);
    await expectTidyHeader(page);
  });

  test('Monat: mehrtägige Termine als durchgehender Balken, nicht pro Tag', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const bars = page.locator('.mbar', { hasText: 'Ferienlager' });
    expect(await bars.count()).toBeGreaterThanOrEqual(1);
    expect(await bars.count()).toBeLessThanOrEqual(2); // bei Wochenwechsel zwei Teile
    await expect(page.locator('.mchip', { hasText: 'Ferienlager' })).toHaveCount(0);
    await bars.first().click();
    await expect(page.getByRole('dialog').locator('input').first()).toHaveValue('Ferienlager');
  });

  test('Listen: Einkauf nur mit Essensplaner', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    await expect(page.locator('.card h2', { hasText: 'To-Do' })).toBeVisible();
    await expect(page.locator('.card h2', { hasText: 'Einkauf' })).toHaveCount(0);
    await page.getByLabel('Neu', { exact: true }).click();
    await expect(page.locator('.menu-item', { hasText: 'Einkauf' })).toHaveCount(0);
  });

  test('Kalender: später beginnender Termin liegt in voller Breite über dem laufenden statt ihn zu halbieren', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    // nächste Woche, gleicher Wochentag: dort liegt nichts von anderen Tests
    const ids = await page.evaluate(async () => {
      const mk = async (title: string, h: number, m: number, min: number) => {
        const s = new Date(); s.setDate(s.getDate() + 7); s.setHours(h, m, 0, 0);
        const r = await fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, start: s.toISOString(), end: new Date(+s + min * 60_000).toISOString(), allDay: false, memberIds: [] }) });
        return (await r.json()).id as string;
      };
      return [await mk('Langes Essen', 15, 0, 8 * 60), await mk('Fussballtraining Nutzer 3', 16, 45, 90)];
    });
    await page.reload();
    await page.getByRole('button', { name: 'Weiter' }).click();
    const long = page.locator('.blk', { hasText: 'Langes Essen' });
    const train = page.locator('.blk', { hasText: 'Fussballtraining' });
    await train.scrollIntoViewIfNeeded();
    const [longB, trainB] = [(await long.boundingBox())!, (await train.boundingBox())!];
    const colB = await train.evaluate((el) => { const r = el.parentElement!.getBoundingClientRect(); return { x: r.x, width: r.width }; });
    expect(trainB.width).toBeGreaterThan(colB.width - 8); // volle Spaltenbreite (vorher: halbe)
    expect(trainB.x).toBeLessThan(colB.x + 4);
    expect(trainB.y).toBeGreaterThan(longB.y + 30); // Titel des langen Termins bleibt oben sichtbar
    await expect(train).toHaveClass(/\bover\b/);
    await expect(train).toContainText('16:45');
    await page.screenshot({ path: 'test-results/ueberlappung-woche-ipad.png' });
    await page.evaluate((list) => Promise.all(list.map((id) => fetch(`/api/events/${id}`, { method: 'DELETE' }))), ids);
  });

  test('Termin mit Ort zeigt eine kleine Karte (ohne die App zu verlassen); Schalter aus ⇒ keine', async ({ page }) => {
    // kein Netz zu OpenStreetMap im Test: Ort und Kartenbild simuliert
    const asked: string[] = [];
    await page.route('**/api/geo?*', (r) => { asked.push(new URL(r.request().url()).searchParams.get('q')!); return r.fulfill({ json: { lat: 52.5163, lon: 13.3777 } }); });
    await page.route('**/api/geo/tile/**', (r) => r.fulfill({ path: join(import.meta.dirname, 'fixtures', 'tile.png'), contentType: 'image/png' }));
    for (const [size, name] of [[IPAD, 'ipad'], [IPHONE, 'iphone']] as const) {
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await page.locator('.blk, .ag-item', { hasText: 'Zahnarzt' }).first().click();
      const map = page.getByRole('img', { name: /^Karte: Praxis Dr\. Meyer/ });
      await expect(map).toBeVisible();
      await expect(map.locator('img').first()).toHaveJSProperty('complete', true);
      await expect(map.getByText('© OpenStreetMap-Mitwirkende')).toBeVisible(); // Namensnennung Pflicht
      await expect(map.locator('a')).toHaveCount(0); // kein Link aus der App heraus
      const [box, dlg] = [(await map.boundingBox())!, (await page.locator('.modal').boundingBox())!];
      expect(box.x + box.width).toBeLessThanOrEqual(dlg.x + dlg.width); // nichts ragt heraus
      await page.screenshot({ path: `test-results/karte-${name}.png` });
      await page.getByRole('button', { name: 'Schließen' }).click();
    }
    expect(asked[0]).toBe('Praxis Dr. Meyer');
    const set = (v: boolean) => page.evaluate((on) => fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ calendar: { map: on } }) }), v);
    await set(false);
    try {
      await page.reload();
      await page.locator('.blk, .ag-item', { hasText: 'Zahnarzt' }).first().click();
      await expect(page.locator('.modal')).toContainText('Praxis Dr. Meyer');
      await expect(page.locator('.evmap')).toHaveCount(0);
    } finally { await set(true); }
  });

  test('Sicherung am zweiten Ort: Stand unter „Daten“, Hinweis bei Problem führt dorthin', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.getByRole('switch', { name: 'Erweiterte Einstellungen' }).click();
    await page.locator('.tab', { hasText: 'Daten' }).click();
    await expect(page.locator('.card', { hasText: 'Sicherung am zweiten Ort' })).toContainText('Noch nicht eingerichtet'); // Testserver ohne BACKUP_DIR
    // eingerichtet, aber Ordner fehlt (simuliert)
    await page.route('**/api/admin/backup', (r) => r.fulfill({ json: { configured: true, dir: '/Volumes/STICK/Kompass', lastOkAt: null, lastError: 'Ordner für die Sicherung fehlt: /Volumes/STICK/Kompass' } }));
    await page.goto('/#/calendar');
    await page.reload();
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Allgemein' }).click();
    const banner = page.getByTestId('problems');
    await expect(banner).toContainText('Sicherung am zweiten Ort klappt nicht');
    await banner.getByRole('button', { name: 'Ansehen' }).click();
    await expect(page.locator('.tab.on')).toHaveText(/Daten/);
    await expect(page.getByTestId('backup-status')).toContainText('Ordner für die Sicherung fehlt');
    await page.screenshot({ path: 'test-results/sicherung-ipad.png' });
  });

  test('Seltenes lädt erst beim Öffnen (kleineres Startpaket)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.blk').first()).toBeVisible();
    const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\/assets\/.+\.js$/.test(n)).map((n) => n.split('/').pop()!));
    expect((await loaded()).some((n) => n.startsWith('settings-'))).toBe(false);
    await page.goto('/#/settings');
    await expect(page.locator('.tab').first()).toBeVisible();
    expect((await loaded()).some((n) => n.startsWith('settings-'))).toBe(true);
  });

  test('Listen: To-Do füllt die Breite, mit Einkauf je die Hälfte', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    const board = (await page.locator('.board').boundingBox())!;
    const todo = page.locator('.board > .card', { has: page.locator('h2', { hasText: 'To-Do' }) });
    expect((await todo.boundingBox())!.width).toBeGreaterThan(board.width - 2);
    const setMeal = (on: boolean) => page.evaluate((v) => fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ features: { mealPlanner: v } }) }), on);
    await setMeal(true);
    try {
      await page.reload();
      await expect(page.locator('.card h2', { hasText: 'Einkauf' })).toBeVisible();
      const [a, b] = await page.locator('.board > .card').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
      expect(Math.abs(a! - b!)).toBeLessThan(2);
      expect(a).toBeGreaterThan(board.width / 2 - 12);
    } finally { await setMeal(false); }
  });

  test('Bildschirm wachhalten lässt sich pro Gerät ausschalten (bleibt nach Neuladen aus)', async ({ page }) => {
    // Wachhalte-Funktion des Browsers durch einen Zaehler ersetzen
    await page.addInitScript(() => {
      const w = window as unknown as { __wl: { requests: number; releases: number } };
      w.__wl = { requests: 0, releases: 0 };
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
        w.__wl.requests++;
        const listeners: (() => void)[] = [];
        return { addEventListener: (_: string, f: () => void) => listeners.push(f), release: async () => { w.__wl.releases++; listeners.forEach((f) => f()); } };
      } } });
    });
    const wl = () => page.evaluate(() => (window as unknown as { __wl: { requests: number; releases: number } }).__wl);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    const row = page.locator('.set-row', { hasText: 'Bildschirm wachhalten' });
    const sw = row.getByRole('switch', { name: 'Bildschirm wachhalten' });
    await expect(sw).toHaveAttribute('aria-checked', 'true'); // Standard: an
    await page.mouse.click(700, 60); // erstes Tippen fordert an (Browser-Vorgabe)
    await expect.poll(async () => (await wl()).requests).toBeGreaterThan(0);
    await sw.click();
    await expect.poll(async () => (await wl()).releases).toBeGreaterThan(0);
    await expect(row).toContainText('Aus – das Gerät sperrt sich');
    await page.reload();
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    await page.mouse.click(700, 60);
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    expect((await wl()).requests).toBe(0);
  });

  test('Monat zeigt Kalenderwochen (abschaltbar unter Allgemein)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Monat');
    const kw = page.locator('.mkw');
    const rows = (await page.locator('.mcell').count()) / 7;
    await expect(kw).toHaveCount(rows);
    await expect(kw.first()).toHaveText(/^KW \d{1,2}$/);
    // Ausschalten -> verschwinden; wieder einschalten (andere Tests erwarten den Standard)
    const toggle = async () => {
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Kalender' }).click();
      await page.getByRole('switch', { name: 'KW' }).click();
      await page.goto('/#/calendar');
    };
    await toggle();
    await expect(page.locator('.mkw')).toHaveCount(0);
    await toggle();
    await expect(page.locator('.mkw')).toHaveCount(rows);
  });

  test('Erinnerungen: iPhone in Safari bekommt den Hinweis „Zum Home-Bildschirm“', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' }));
    await page.setViewportSize(IPHONE);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Erinnerungen$/ }) });
    await expect(card.getByTestId('push-hint')).toContainText('Zum Home-Bildschirm');
    await expect(card.getByRole('button', { name: 'Einschalten' })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/erinnerungen-iphone.png', fullPage: true });
  });

  test('Erinnerungen ein- und ausschalten, Vorlauf wählen', async ({ page }) => {
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    const keys = { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') };
    // Echte Push-Dienste gibt es im Test nicht: Erlaubnis und Abo des Browsers nachbilden
    await page.addInitScript((k) => {
      let cur: object | null = null;
      Object.defineProperty(Notification, 'permission', { get: () => 'default' });
      Notification.requestPermission = async () => 'granted';
      const pm = {
        getSubscription: async () => cur,
        subscribe: async (o: { applicationServerKey: Uint8Array }) => (cur = { options: o, toJSON: () => ({ endpoint: 'https://web.push.apple.com/e2e', keys: k }), unsubscribe: async () => { cur = null; return true; } }),
      };
      Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', { get: () => pm });
    }, keys);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Erinnerungen$/ }) });
    await card.getByRole('button', { name: 'Einschalten' }).click();
    await expect(card).toContainText('Eingeschaltet. Tippe auf „Test senden“');
    await expect(card.locator('.list-item', { hasText: 'dieses Gerät' })).toHaveCount(1);
    await card.getByLabel('Vorlauf').selectOption({ label: '1 Std. vorher' });
    await card.getByRole('radio', { name: 'Alle' }).click();
    await expect(card).toContainText('alle Termine und Aufgaben');
    await card.getByLabel('Wochenvorschau um').fill('09:00');
    await expect(card).toContainText('sonntags 09:00 Uhr');
    await page.reload();
    await page.locator('.tab', { hasText: 'Konto' }).click();
    await expect(card.getByLabel('Vorlauf')).toHaveValue('60');
    await page.screenshot({ path: 'test-results/erinnerungen-ipad.png', fullPage: true });
    // nach Neuladen hat der nachgebildete Browser kein Abo mehr -> ehrlich „Ausgeschaltet“, Gerät bleibt in der Liste
    await expect(card.locator('.set-row', { hasText: 'Auf diesem Gerät' })).toContainText('Ausgeschaltet');
    const item = card.locator('.list-item');
    await item.getByRole('button', { name: 'Entfernen' }).click();
    await expect(item).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(item).toHaveCount(1);
    const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/push/subscriptions/'), { timeout: 10_000 });
    await item.getByRole('button', { name: 'Entfernen' }).click();
    expect((await gone).status()).toBe(200);
    await card.getByLabel('Vorlauf').selectOption({ label: '15 Min. vorher' });
    await card.getByRole('radio', { name: 'Meine' }).click();
  });

  for (const [name, size] of [['iPad', IPAD], ['iPhone', IPHONE]] as const) {
    test(`Einstellungen zeigen Version und Git-Stand (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      const v = page.getByTestId('version');
      await v.scrollIntoViewIfNeeded();
      await expect(v).toContainText(/Kompass Version \d+\.\d+\.\d+ · Stand [0-9a-f]{7,} vom \d{1,2}\.\d{1,2}\.\d{4}/);
      await expect(v.locator('.note')).toHaveCount(0); // App und Server passen zusammen
      await page.screenshot({ path: `test-results/version-${name}.png` });
    });
  }

  test('Version: Hinweis, wenn der Server einen anderen Stand hat (Update nicht durchgelaufen)', async ({ page }) => {
    await page.route('**/api/health', (r) => r.fulfill({ json: { ok: true, version: '0.0.1', commit: 'deadbee', date: null, startedAt: '' } }));
    await page.setViewportSize(IPHONE);
    await page.goto('/#/settings');
    const v = page.getByTestId('version');
    await v.scrollIntoViewIfNeeded();
    await expect(v.locator('.note')).toContainText('Der Server läuft mit einem anderen Stand: Version 0.0.1 · Stand deadbee');
    await expect(v.getByRole('button', { name: 'Neu laden' })).toBeVisible();
    await page.screenshot({ path: 'test-results/version-abweichung.png' });
  });

  test('Einstellungen am iPhone: Auswahl mit vielen Optionen in einer Reihe, volle Breite', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    for (const title of ['Design', 'Startansicht']) {
      const row = page.locator('.set-row', { has: page.locator('b', { hasText: new RegExp(`^${title}$`) }) });
      const tops = await row.locator('.seg button').evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
      expect(new Set(tops).size, `${title}: eine Reihe`).toBe(1);
      const [seg, card] = [await row.locator('.seg').boundingBox(), await page.locator('.card', { has: row }).boundingBox()];
      expect(seg!.x + seg!.width).toBeLessThanOrEqual(card!.x + card!.width);
      expect(seg!.width).toBeGreaterThan(card!.width * 0.8);
    }
    await expect(page.locator('.set-row', { hasText: 'Bildschirm wachhalten' }).getByRole('switch')).toBeVisible();
    // Touch-first: jeder Auswahlknopf mind. 44 px hoch
    const heights = await page.locator('.pane .seg button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  });

  test('Fenster und Menüs liegen über der ganzen Seite, auch aus einer Karte heraus', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.getByRole('switch', { name: 'Erweiterte Einstellungen' }).click(); // anfangs aus
    await page.locator('.tab', { hasText: 'Logins' }).click();
    await page.locator('.pane .card').getByRole('button', { name: 'Passwort' }).first().click();
    const bg = page.locator('.modal-bg');
    await expect(bg).toBeVisible();
    expect(await bg.evaluate((el) => el.parentElement === document.body)).toBe(true);
    expect(await bg.boundingBox()).toMatchObject({ x: 0, y: 0, width: IPAD.width, height: IPAD.height });
    await page.getByRole('button', { name: 'Schließen' }).click();
    await page.goto('/#/calendar');
    await page.getByLabel('Ansicht', { exact: true }).click();
    expect(await page.locator('.popover').evaluate((el) => el.parentElement === document.body)).toBe(true);
  });

  test('Einstellungen: keine doppelten Schalter; Abmelden zuletzt; API-Schlüssel nur „Erweitert“', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    const adv = page.getByRole('switch', { name: 'Erweiterte Einstellungen' });
    const setAdv = async (on: boolean) => { if ((await adv.getAttribute('aria-checked')) !== String(on)) await adv.click(); };
    await setAdv(false);
    // je Bereich ein Reiter, für Eltern immer – auch ohne „Erweitert“; keine doppelten Schalter unter „Anzeige“
    await expect(page.locator('.tab')).toHaveText([/Allgemein/, /Anzeige/, /Aufgaben/, /Familie/, /Kalender/, /Konto/, /Stundenplan/]);
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    await expect(page.getByRole('switch', { name: 'Essensplaner' })).toHaveCount(0);
    await page.locator('.tab', { hasText: 'Konto' }).click();
    await expect(page.getByText('Neuer API-Schlüssel')).toHaveCount(0);
    const logout = page.getByTestId('logout');
    const cards = await page.locator('.pane .card').evaluateAll((cs) => Math.max(...cs.map((c) => c.getBoundingClientRect().bottom)));
    expect((await logout.boundingBox())!.y).toBeGreaterThan(cards); // nach allen Karten
    expect((await logout.boundingBox())!.width).toBeLessThanOrEqual(320); // am iPad nicht bildschirmbreit
    await setAdv(true);
    await expect(page.getByText('Neuer API-Schlüssel')).toBeVisible();
    await expect(page.locator('.tab')).toHaveText([/Allgemein/, /Anzeige/, /Aufgaben/, /Daten/, /Familie/, /Kalender/, /Konto/, /Logins/, /Stundenplan/]);
  });

  test('Woche: kurze Termine einzeilig („13:00 Titel“), keine abgeschnittenen Uhrzeiten', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const short = page.locator('.blk.short').first();
    await expect(short).toBeVisible();
    await expect(short.locator('.bm')).toHaveText(/^\d\d:\d\d$/);
    const h = await short.evaluate((el) => [el.scrollHeight, el.clientHeight]);
    expect(h[0]).toBeLessThanOrEqual(h[1]! + 1);
  });

  test('Aufgaben am iPad: alle Spalten sichtbar, ohne seitliches Scrollen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const board = page.locator('.board');
    await expect(board.locator('.card').first()).toBeVisible();
    const [sw, cw] = await board.evaluate((b) => [b.scrollWidth, b.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw);
  });

  test('Rückgängig: Aufgabe kommt mit Erledigt-Status zurück; ohne Rückgängig wird nach 6 s gelöscht', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    await page.evaluate(() => fetch('/api/todos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Undo-Test', list: 'chores', memberId: null, repeat: 'none' }) }));
    await page.reload();
    const row = page.locator('.item', { hasText: 'Undo-Test' });
    await row.getByRole('button', { name: 'Erledigt' }).click();
    await expect(row).toHaveClass(/done/);
    await row.getByRole('button', { name: '„Undo-Test“ löschen' }).click();
    await expect(row).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(row).toHaveClass(/done/); // gleicher Eintrag, nicht neu angelegt
    const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/todos/'), { timeout: 10_000 });
    await row.getByRole('button', { name: '„Undo-Test“ löschen' }).click();
    expect((await gone).ok()).toBe(true);
    await page.reload();
    await expect(page.locator('.item', { hasText: 'Undo-Test' })).toHaveCount(0);
  });

  test('Rückgängig: gelöschter Termin verschwindet sofort und kommt zurück', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.evaluate(() => {
      const s = new Date(); s.setHours(8, 0, 0, 0);
      return fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Undo-Termin', start: s.toISOString(), end: new Date(+s + 3_600_000).toISOString(), allDay: false, memberIds: [] }) });
    });
    await page.reload();
    await chooseView(page, 'Tag');
    await page.locator('.blk', { hasText: 'Undo-Termin' }).first().click();
    await page.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.locator('.modal')).toHaveCount(0);
    const blk = page.locator('.blk', { hasText: 'Undo-Termin' });
    await expect(blk).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(blk).toHaveCount(1);
    await page.waitForTimeout(6500); // Rückgängig: nichts gelöscht
    await page.reload();
    await chooseView(page, 'Tag');
    await expect(blk).toHaveCount(1);
    // ohne Rückgängig, App in den Hintergrund (iPhone: App wechseln): Löschen geht sofort ab, nicht erst nach 6 s
    await blk.click();
    await page.getByRole('button', { name: 'Löschen' }).click();
    const sent = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/events/'), { timeout: 2000 });
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect((await sent).ok()).toBe(true);
    await page.reload();
    await chooseView(page, 'Tag');
    await expect(page.locator('.blk', { hasText: 'Undo-Termin' })).toHaveCount(0);
  });

  test('Termin-Formular: oben nur Was/Für wen/Wann, Rest unter „Mehr“ mit Kurzfassung', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.getByLabel('Neu', { exact: true }).click();
    await page.locator('.menu-item').first().click();
    const modal = page.locator('.modal');
    await expect(modal.getByLabel('Titel')).toBeVisible();
    await expect(modal.getByLabel('Ende Datum')).toHaveCount(0); // ein Tag: kein zweites Datum
    await expect(modal.getByLabel('Ort')).toHaveCount(0); // unter „Mehr“
    await modal.getByLabel('Beginn Uhrzeit').fill('16:15');
    await expect(modal.getByLabel('Ende Uhrzeit')).toHaveValue('17:15'); // Dauer bleibt
    const more = modal.getByRole('button', { name: /Mehr/ });
    await more.click();
    await modal.getByLabel('Ort').fill('Halle');
    await more.click();
    await expect(more).toContainText('Halle');
    await page.screenshot({ path: 'test-results/formular-iphone.png' });
  });

  test('Überschneidung: Hinweis im Formular und Markierung in der Woche', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const me = await page.evaluate(() => fetch('/api/members').then((r) => r.json()));
    const id = me[1].id as string;
    await addEventToday(page, 'Yoga', 6, 0, 60, [id]);
    await addEventToday(page, 'Elternabend', 6, 30, 60, [id]);
    await page.reload();
    await chooseView(page, 'Tag');
    await expect(page.locator('.blk.clash', { hasText: 'Yoga' })).toHaveCount(1);
    await expect(page.locator('.blk.clash', { hasText: 'Elternabend' })).toHaveCount(1);
    await page.locator('.blk', { hasText: 'Yoga' }).click();
    await expect(page.getByTestId('clash')).toContainText('„Elternabend“');
    await page.getByRole('button', { name: 'Abbrechen' }).click();
  });

  test('Termin lange halten und ziehen: verschoben, mit Rückgängig', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Zieh-Test', 8, 0, 60);
    await page.reload();
    await chooseView(page, 'Tag');
    const blk = page.locator('.blk', { hasText: 'Zieh-Test' });
    await blk.scrollIntoViewIfNeeded();
    const box = (await blk.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await expect(blk).toHaveClass(/dragging/);
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 46, { steps: 6 }); // +1 Std. (46 px je Stunde bei „Normal“)
    await page.mouse.up();
    await expect(page.locator('.toast')).toContainText('09:00–10:00');
    await expect(page.locator('.modal')).toHaveCount(0); // kein Formular nach dem Ziehen
    // nur lange halten, nicht bewegen: nichts speichern, keine Meldung
    await page.getByRole('button', { name: 'Rückgängig' }).waitFor({ state: 'detached', timeout: 8000 });
    const b0 = (await blk.boundingBox())!;
    await page.mouse.move(b0.x + b0.width / 2, b0.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page.locator('.toast')).toHaveCount(0);
    await page.reload();
    await chooseView(page, 'Tag');
    await expect(blk.locator('.bm')).toContainText('09:00 – 10:00');
    // Rückgängig nach erneutem Ziehen
    await blk.scrollIntoViewIfNeeded();
    const b2 = (await blk.boundingBox())!;
    await page.mouse.move(b2.x + b2.width / 2, b2.y + 10);
    await page.mouse.down();
    await page.waitForTimeout(600);
    await page.mouse.move(b2.x + b2.width / 2, b2.y + 10 + 29, { steps: 4 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await page.waitForTimeout(500);
    await page.reload();
    await chooseView(page, 'Tag');
    await expect(blk.locator('.bm')).toContainText('09:00 – 10:00');
  });

  test('Wischen blättert (Pfeile bleiben)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const label = page.locator('.dayhead').first();
    const before = await label.textContent();
    await page.locator('.cal-wrap').evaluate((el) => {
      const t = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(700)], changedTouches: [t(700)], bubbles: true }));
      el.dispatchEvent(new TouchEvent('touchmove', { touches: [t(600)], changedTouches: [t(600)], bubbles: true }));
      (window as unknown as { __mid: string }).__mid = (el as HTMLElement).style.transform; // folgt dem Finger
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(520)], bubbles: true }));
    });
    expect(await page.evaluate(() => (window as unknown as { __mid: string }).__mid)).toBe('translateX(-30px)');
    expect(await page.locator('.cal-wrap').evaluate((el) => (el as HTMLElement).style.transform)).toBe('');
    await expect(label).not.toHaveText(before!);
    await page.getByLabel('Zurück').click();
    await expect(label).toHaveText(before!);
  });

  test('Aufgabe antippen ⇒ bearbeiten; wöchentliche Erinnerung mit Wochentag und Uhrzeit', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/chores');
    await page.evaluate(() => fetch('/api/todos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Tonne raus', list: 'chores', memberId: null, repeat: 'weekly' }) }));
    await page.reload();
    await page.getByRole('button', { name: '„Tonne raus“ bearbeiten' }).first().click();
    const modal = page.locator('.modal');
    await modal.getByRole('switch', { name: 'Erinnern' }).click();
    await modal.getByRole('radio', { name: 'Di' }).click();
    await modal.getByLabel('Erinnern um').fill('19:30');
    await page.screenshot({ path: 'test-results/aufgabe-erinnern-iphone.png' });
    await modal.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('.item', { hasText: 'Tonne raus' }).first()).toContainText('Di 19:30');
    await page.reload();
    await expect(page.locator('.item', { hasText: 'Tonne raus' }).first()).toContainText('Di 19:30');
  });

  test('Aufgaben am iPhone: Einträge sichtbar, Spalten überlappen nicht', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/chores');
    await expect(page.locator('.board .item').first()).toBeVisible();
    const boxes = await page.locator('.board > .card').evaluateAll((cs) => cs.map((c) => c.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]![0]).toBeGreaterThanOrEqual(boxes[i - 1]![1]!);
    const h = await page.locator('.board .card .scroll').first().evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThan(40);
    await page.screenshot({ path: 'test-results/aufgaben-iphone.png' });
  });

  test('Kalender lädt seit Stunden nicht: Punkt am Zahnrad, Hinweis mit „Ansehen“', async ({ page }) => {
    const twoHours = new Date(Date.now() - 3 * 3600_000).toISOString();
    await page.route('**/api/calendars', async (r) => {
      const res = await r.fetch();
      const list = await res.json();
      await r.fulfill({ json: [...list, { id: 'x', name: 'Schule', account: 'schule.ics', provider: 'ics', memberId: null, enabled: true, lastSync: twoHours, lastError: 'HTTP 404' }] });
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.getByRole('button', { name: 'Einstellungen – etwas klappt nicht' })).toHaveClass(/has-dot/);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    const banner = page.getByTestId('problems');
    await expect(banner).toContainText('„schule.ics“ lädt nicht');
    await banner.getByRole('button', { name: 'Ansehen' }).click();
    await expect(page.locator('.tab.on')).toHaveText(/Familie/);
    await page.screenshot({ path: 'test-results/problem-ipad.png' });
  });

  test('Kompass aufs Handy: QR-Code am iPad, am iPhone nur die Schritte', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    const card = page.locator('.card', { hasText: 'Kompass aufs Handy' });
    await expect(card.getByTestId('qr')).toBeVisible();
    await expect(card.locator('.steps li')).toHaveCount(4);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/handy-ipad.png' });
  });

  test('Ruhemodus nachts: nach 2 Min. große Uhr, Tippen weckt', async ({ page }) => {
    const night = new Date(); night.setHours(23, 0, 0, 0);
    await page.clock.install({ time: night });
    await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ quiet: 'on' })));
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    await expect(page.getByTestId('quiet')).toHaveCount(0);
    await page.clock.fastForward('02:10');
    const quiet = page.getByTestId('quiet');
    await expect(quiet).toBeVisible();
    await expect(quiet).toContainText('23:02');
    await page.clock.runFor(1500); // Einblenden abwarten
    await page.screenshot({ path: 'test-results/ruhemodus-ipad.png', animations: 'disabled' });
    await quiet.click({ position: { x: 700, y: 700 } }); // dort läge darunter das Zeitraster (neuer Termin)
    await expect(quiet).toHaveCount(0);
    await expect(page.locator('.modal')).toHaveCount(0); // Wecken löst darunter nichts aus
  });

  test('„Mein Tag“ fürs Kind: Bildkarten abhaken gibt Sterne', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const kidCol = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
    await expect(kidCol).toBeVisible();
    await kidCol.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day).toBeVisible();
    const before = Number((await day.locator('.kid-stars').textContent())!.match(/\d+/)![0]);
    const card = day.locator('.kid-card:not(.done)').first();
    await card.click();
    await expect(day.locator('.kid-stars')).toContainText(String(before + 1));
    await page.waitForTimeout(950);
    await page.screenshot({ path: 'test-results/mein-tag-ipad.png' });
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
    await pick.getByRole('button', { name: 'Haustier füttern hinzufügen' }).dblclick();
    await expect(pick.getByRole('button', { name: 'Haustier füttern (schon da)' })).toBeDisabled();
    await expect.poll(() => page.evaluate(() => fetch('/api/todos').then((r) => r.json())
      .then((ts: { title: string }[]) => ts.filter((t) => t.title === 'Haustier füttern').length))).toBe(1);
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
    await page.evaluate(() => fetch('/api/todos').then((r) => r.json()).then((ts: { id: string; title: string }[]) =>
      Promise.all(ts.filter((t) => ['Lesen', 'Haustier füttern'].includes(t.title)).map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' })))));
    // abschalten ⇒ Knopf weg
    const set = (v: boolean) => page.evaluate((on) => fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ todos: { templates: on } }) }), v);
    await set(false);
    try {
      await page.reload();
      await expect(page.locator('.board > .card').first()).toBeVisible();
      await expect(page.getByRole('button', { name: 'Vorlagen' })).toHaveCount(0);
    } finally { await set(true); }
  });

  test('Stufen: Fortschritt bei „Mein Tag“, Feier bei der Beförderung – einmal für alle Geräte', async ({ page, browser }) => {
    await page.setViewportSize(IPAD);
    // Sternzahl vorgeben: 9 insgesamt, nach dem Abhaken 10 ⇒ „Wanderer“
    let total = 9;
    await page.route('**/api/todos/stars', async (r) => {
      const real = await (await r.fetch()).json() as Record<string, { week: number; total: number }>;
      await r.fulfill({ json: Object.fromEntries(Object.entries(real).map(([id, v]) => [id, { ...v, total }])) });
    });
    await page.goto('/#/chores');
    const kidCol = page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first();
    await kidCol.getByRole('button', { name: 'Mein Tag' }).click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day.locator('.kid-rank')).toContainText('Entdecker');
    await expect(day.locator('.kid-rank')).toContainText('Noch 1 ⭐ bis 🥾 Wanderer');
    await expect(page.locator('.kid-party')).toHaveCount(0); // Öffnen allein feiert nicht
    total = 10;
    await day.locator('.kid-card:not(.done)').first().click();
    const party = page.getByRole('button', { name: /Befördert: Wanderer/ });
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
    await day.locator('.kid-card:not(.done)').first().click();
    await expect(day.locator('.kid-rank')).toContainText('Wanderer');
    await expect(page.locator('.kid-party')).toHaveCount(0);
    await day.locator('.kid-card.done').first().click(); // zurück
    await day.getByRole('button', { name: 'Schließen' }).click();
    // zweites Gerät (anderer Browser): dieselbe Beförderung wird dort nicht noch einmal gefeiert
    const other = await browser.newContext({ storageState: auth('admin'), viewport: IPHONE, baseURL: test.info().project.use.baseURL });
    const p2 = await other.newPage();
    let total2 = 9;
    await p2.route('**/api/todos/stars', async (r) => {
      const real = await (await r.fetch()).json() as Record<string, { week: number; total: number }>;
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
    await other.close();
  });

  test('Mitteilung angetippt, Kompass schon offen: wechselt zur passenden Seite', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    const send = (url: string) => page.evaluate((u) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'kompass-open', url: u } })), url);
    await send('/#/chores');
    await expect(page).toHaveURL(/#\/chores$/);
    await expect(page.locator('.board')).toBeVisible();
    await send('https://evil.example/#/lists'); // fremde Adresse: ignorieren
    await page.waitForTimeout(200);
    await expect(page).toHaveURL(/#\/chores$/);
  });

  test('Rückgängig nach kurzem App-Wechsel: Aufgabe wird wiederhergestellt statt stiller Nichtreaktion', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    await page.evaluate(() => fetch('/api/todos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Spät-Undo', list: 'chores', memberId: null, repeat: 'none' }) }));
    await page.reload();
    const row = page.locator('.item', { hasText: 'Spät-Undo' });
    await row.getByRole('button', { name: 'Erledigt' }).click();
    await row.getByRole('button', { name: '„Spät-Undo“ löschen' }).click();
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
    const kidId = await page.locator('.board > .card', { has: page.getByRole('button', { name: 'Mein Tag' }) }).first()
      .evaluate(() => fetch('/api/members').then((r) => r.json()).then((ms: { id: string; parent?: boolean }[]) => ms.filter((m) => !m.parent).at(-1)!.id));
    const wd = ((new Date().getDay() + 6) % 7) + 1; // 1 = Mo
    const mk = (title: string, weekday: number) => page.evaluate(({ title, weekday, kidId }) => fetch('/api/todos', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, list: 'chores', memberId: kidId, repeat: 'weekly', remind: { time: '18:00', weekday } }) }), { title, weekday, kidId });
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

  test('Termin über Mitternacht: „ab“/„bis“ statt „22:00 – 01:00“; Warnzeichen wird im Termin erklärt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await addEventToday(page, 'Nachtfahrt', 22, 0, 180);
    await page.reload();
    await chooseView(page, 'Tag');
    await expect(page.locator('.blk', { hasText: 'Nachtfahrt' }).locator('.bm')).toHaveText('ab 22:00');
    await page.getByLabel('Weiter').click();
    await expect(page.locator('.blk', { hasText: 'Nachtfahrt' }).locator('.bm')).toHaveText('bis 01:00');
    // Warnzeichen an einem Termin, der nur angesehen werden kann (z. B. aus Google): Detail erklärt es
    await page.getByLabel('Heute').click();
    await chooseView(page, 'Woche');
    const ro = page.locator('.blk.clash').filter({ hasNotText: 'Undo' }).first();
    await ro.click();
    await expect(page.getByTestId('clash')).toContainText('Überschneidung – zur selben Zeit:');
  });

  test('Einstellungen: zuerst „Allgemein“, danach der zuletzt benutzte Reiter; ausgeblendeter Reiter ⇒ wieder der erste', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await expect(page.locator('.tab.on')).toHaveText(/Allgemein/);
    const adv = page.getByRole('switch', { name: 'Erweiterte Einstellungen' });
    await expect(adv).toHaveAttribute('aria-checked', 'false'); // „Erweitert“ ist anfangs aus, auch am großen Bildschirm
    await expect(page.locator('.tab', { hasText: 'Daten' })).toHaveCount(0);
    await adv.click();
    await page.locator('.tab', { hasText: 'Daten' }).click();
    // zum Kalender und zurück: wieder „Daten“ (auch nach Neuladen)
    await page.goto('/#/calendar');
    await page.goto('/#/settings');
    await expect(page.locator('.tab.on')).toHaveText(/Daten/);
    await page.reload();
    await expect(page.locator('.tab.on')).toHaveText(/Daten/);
    await adv.click(); // aus ⇒ Daten verschwindet ⇒ Allgemein
    await expect(page.locator('.tab.on')).toHaveText(/Allgemein/);
    await adv.click();
  });

  test('Aufgaben: Spalte „Alle“ in den Einstellungen abschaltbar', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Aufgaben' }).click();
    const sw = page.getByRole('switch', { name: 'Spalte Alle' });
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await sw.click();
    await expect(page.locator('.set-row', { hasText: 'Spalte „Alle“' })).toContainText('ausgeblendet');
    await page.screenshot({ path: 'test-results/einstellungen-aufgaben.png' });
    await page.goto('/#/chores');
    await expect(page.locator('.board > .card h2', { hasText: /^Alle$/ })).toHaveCount(0);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Aufgaben' }).click();
    await page.getByRole('switch', { name: 'Spalte Alle' }).click();
    await page.goto('/#/chores');
    await expect(page.locator('.board > .card h2', { hasText: /^Alle$/ })).toHaveCount(1);
  });

  test('Person entfernen lässt sich rückgängig machen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 2/ }).click();
    await page.getByRole('button', { name: 'Person entfernen' }).click();
    await expect(page.getByRole('button', { name: /Nutzer 2/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByRole('button', { name: /Nutzer 2/ })).toBeVisible();
    await page.waitForTimeout(6500); // nach Ablauf der Frist darf nichts geloescht worden sein
    const members = await page.request.get('/api/members').then((r) => r.json());
    expect(members.map((m: { name: string }) => m.name)).toContain('Nutzer 2');
  });
});

test.describe('Wand-Display (Kinder)', () => {
  test.use({ storageState: auth('wall') });

  test('Aufgaben abhaken ja, löschen nein', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const check = page.getByRole('button', { name: 'Erledigt' }).first();
    await check.click();
    await expect(page.getByRole('button', { name: 'Wieder öffnen' }).first()).toBeVisible();
    await expect(page.locator('.item .del')).toHaveCount(0);
  });

  test('sieht den Stundenplan, kann ihn aber nicht bearbeiten', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.locator('.nav-btn', { hasText: 'Stundenplan' }).click();
    await expect(page.locator('.tt-line', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
  });
});
