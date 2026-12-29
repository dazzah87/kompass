// Einstellungen: Reiter, Erinnerungen, Version, Sicherung, Hinweise, Personen.
import { createECDH, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  test,
  expect,
  erweitert,
  adminApi,
  auth,
  IPAD,
  IPHONE,
  freshData,
  noon,
  trackFetches,
  fetchCount,
  withProblems,
  preparePage,
  settled,
} from './helpers.ts';
import { backupProblem, findProblems, type BackupStatus } from '../shared/problems.ts';
import { deliveryProblems, holidayProblem } from '../shared/health.ts';
import { sleepProblems, type ReminderHealth } from '../shared/sleep.ts';

const TZ = process.env.TZ ?? 'Europe/Berlin';
import { UNDO_MS } from '../src/lib/undo.ts';
import { E2E_PORT } from '../playwright.config.ts';
import { now } from './clock.ts';

freshData();

test.describe('Einstellungen', () => {
  test.use({ storageState: auth('admin') });

  test('Zahnrad: erstes Tippen öffnet die Einstellungen, zweites führt zurück', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const gear = page.locator('.hdr-right button[aria-label^="Einstellungen"]');
    await gear.click();
    await expect(page).toHaveURL(/#\/settings$/);
    await expect(gear).toHaveAttribute('aria-pressed', 'true');
    // sichtbar „hier bist du“: Knopffarbe wie die gewählte Ansicht; Datum fehlt in den Einstellungen
    expect(await gear.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
      await page.locator('.hdr-right button[aria-label="Suche"]').evaluate((el) => getComputedStyle(el).backgroundColor),
    );
    await expect(page.locator('.hdr-date')).toHaveCount(0);
    await gear.click();
    await expect(page).toHaveURL(/#\/chores$/);
    await expect(page.locator('.hdr-date')).toBeVisible(); // in Aufgaben bleibt das Datum
  });

  test('App füllt den Bildschirm bis ganz unten (kein heller Streifen am iPad)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const app = page.locator('.app');
    await expect(app).toHaveCSS('position', 'fixed');
    const box = await app.boundingBox();
    expect(Math.round(box!.y + box!.height)).toBe(IPAD.height);
  });

  test(
    'Einstellungen scrollen bis an den unteren Rand (kein leerer Streifen); Suche und Termin-Fenster mittig',
    { tag: '@safari' },
    async ({ page }) => {
      await page.setViewportSize(IPAD);
      await page.goto('/#/settings');
      const pane = await page.locator('.pane').boundingBox();
      expect(Math.round(pane!.y + pane!.height)).toBe(IPAD.height);
      await page.getByRole('button', { name: 'Suche' }).click();
      const search = page.getByRole('dialog', { name: 'Suche' }).locator('.modal');
      await search.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const box = await search.boundingBox();
      const mid = box!.y + box!.height / 2;
      expect(Math.abs(mid - IPAD.height / 2)).toBeLessThan(4);
      await page.keyboard.press('Escape');
      // auch das Termin-Fenster steht mittig (alle Fenster wie die Suche)
      await page.goto('/#/calendar');
      await page.getByRole('button', { name: 'Neu', exact: true }).click();
      await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
      const modal = page.getByRole('dialog', { name: 'Neuer Termin' }).locator('.modal');
      // Einblenden (modal-in in motion.css: kommt 12 px von unten) erst abwarten – gemessen wird die Ruhelage
      await modal.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const ev = await modal.boundingBox();
      if (ev!.height < IPAD.height - 40) expect(Math.abs(ev!.y + ev!.height / 2 - IPAD.height / 2)).toBeLessThan(4);
      else expect(ev!.y).toBeGreaterThanOrEqual(0); // höher als der Bildschirm: beginnt oben (safe center)
    },
  );

  test('Einstellungen: Reiter alphabetisch, je ein Wort; Kalender-Konten unter „Familie“, Anzeige/Feiertage unter „Kalender“', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await expect(page.locator('.tabs .tab').first()).toBeVisible();
    const labels = (await page.locator('.tabs .tab').allInnerTexts()).map((t) => t.trim());
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'de')));
    expect(labels).toEqual(expect.arrayContaining(['Anzeige', 'Aufgaben', 'Familie', 'Funktionen', 'Kalender', 'Kinder', 'Konto']));
    expect(labels).not.toContain('Allgemein');
    for (const l of labels) expect(l, 'Reiter haben genau ein Wort').toMatch(/^\S+$/);
    // Kalender verbinden unter „Kalender“ (nicht mehr unter „Familie“); Familienname steht unter „Familie“
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await expect(page.locator('.pane .card h2')).toHaveText(['Familienname', 'Personen', 'Farbe für „Alle“']);
    await expect(page.getByRole('button', { name: /Kalender verbinden/ })).toHaveCount(0);
    await page.locator('.tab', { hasText: 'Kalender' }).click();
    await expect(page.locator('.pane .card h2')).toHaveText([
      'Kalender verbinden',
      'Kalender für die ganze Familie',
      'Darstellung',
      'Feiertage & Schulferien',
    ]);
    await expect(
      page.getByRole('region', { name: 'Kalender von Nutzer 1' }).getByRole('button', { name: /Kalender verbinden/ }),
    ).toBeVisible();
    // „Kinder“: Mein Tag (Unteroptionen nur, wenn an), Wand-iPad mit PIN, Stundenpläne – an einem Ort
    await page.locator('.tab', { hasText: 'Kinder' }).click();
    for (const h of ['„Mein Tag“', 'Wand-iPad (Kinder)', 'Stundenplan'])
      await expect(page.locator('.card h2', { hasText: h })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Stufen' })).toBeVisible();
    await page.getByRole('switch', { name: 'Mein Tag' }).click();
    await expect(page.getByRole('switch', { name: 'Stufen' })).toHaveCount(0);
    await page.getByRole('switch', { name: 'Mein Tag' }).click();
    await expect(page.getByRole('switch', { name: 'Stufen' })).toBeVisible();
    // „Funktionen“: Schalter der Bereiche, Wetter-Schalter in der eigenen Karte „Wetter“, Ort erst, wenn an
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    await expect(page.locator('.pane .card h2')).toHaveText(['Funktionen', 'Wetter']);
    await expect(page.getByPlaceholder('Anderen Ort suchen …')).toHaveCount(0);
    await expect(page.locator('.card', { hasText: 'Funktionen' }).getByRole('switch', { name: 'Wetter anzeigen' })).toHaveCount(0);
    await page
      .locator('.card', { has: page.locator('h2', { hasText: /^Wetter$/ }) })
      .getByRole('switch', { name: 'Wetter anzeigen' })
      .click();
    await expect(page.getByPlaceholder('Anderen Ort suchen …')).toBeVisible();
    await page.getByRole('switch', { name: 'Wetter anzeigen' }).click();
    await page.screenshot({ path: 'test-results/einstellungen-kinder-ipad.png' });
  });

  test('Beispieldaten lassen sich unter „Kalender“ ausschalten', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Kalender' }).click();
    const demo = page.locator('.cal-acc', { hasText: 'Beispieldaten' });
    await expect(demo.getByRole('switch')).toBeVisible();
  });

  test('Familien-Kalender mehreren Personen zuordnen: bleibt in der Liste, Termine für beide', async ({ page }) => {
    const cal = (await adminApi('/calendars', {
      provider: 'ics',
      url: 'https://verein.example/kalender.ics',
      account: 'Verein',
      memberId: null,
    })) as { id: string };
    try {
      for (const size of [IPAD, IPHONE]) {
        await page.setViewportSize(size);
        await page.goto('/#/settings');
        await page.locator('.tab', { hasText: 'Kalender' }).click();
        const who = page.getByRole('group', { name: 'Für wen: Verein' });
        // eingeklappt: nur der blaue Pfeil neben dem Status, Auswahl erst nach Antippen
        const toggle = page.locator('.cal-acc', { hasText: 'Verein' }).getByRole('button', { name: /Für wen\?$/ });
        await expect(who).toHaveCount(0);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect((await toggle.boundingBox())!.height, 'Tippfläche ≥ 44 px').toBeGreaterThanOrEqual(44);
        await page.locator('.cal-acc-box', { has: toggle }).screenshot({ path: `test-results/kalender-fuer-wen-zu-${size.width}.png` });
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(who.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true');
        await who.getByRole('button', { name: 'Nutzer 1' }).click();
        // früher: Auswahl einer Person schob den Kalender zu ihr – er verschwand aus dieser Liste
        await expect(who.getByRole('button', { name: 'Nutzer 1' })).toHaveAttribute('aria-pressed', 'true');
        await who.getByRole('button', { name: 'Nutzer 3' }).click();
        await expect(who.getByRole('button', { name: 'Nutzer 3' })).toHaveAttribute('aria-pressed', 'true');
        await expect(who.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'false');
        // Speichern läuft im Hintergrund – warten, bis der Server beide Personen hat (sonst rot auf langsamen Rechnern)
        const saved = async () => {
          const list = (await page.request.get('/api/calendars').then((r) => r.json())) as {
            id: string;
            memberId: string | null;
            memberIds: string[];
          }[];
          const mine = list.find((c) => c.id === cal.id)!;
          return { memberId: mine.memberId, count: mine.memberIds.length };
        };
        await expect.poll(saved).toEqual({ memberId: null, count: 2 });
        const box = (await page.locator('.cal-acc-box', { has: who }).boundingBox())!;
        expect(box.x + box.width, 'passt in die Breite').toBeLessThanOrEqual(size.width);
        await page.locator('.cal-acc-box', { has: who }).screenshot({ path: `test-results/kalender-fuer-wen-${size.width}.png` });
        await who.getByRole('button', { name: 'Alle' }).click();
        await expect(who.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true');
        await expect.poll(saved).toEqual({ memberId: null, count: 0 });
        await toggle.click();
        await expect(who).toHaveCount(0);
      }
    } finally {
      await adminApi(`/calendars/${cal.id}`, undefined, 'DELETE');
    }
  });

  test('Verbundenen Kalender bearbeiten: Name ändern, Link bleibt geheim', async ({ page }) => {
    const cal = (await adminApi('/calendars', {
      provider: 'ics',
      url: 'https://verein.example/alt.ics',
      account: 'Alter Name',
      memberId: null,
    })) as { id: string };
    try {
      for (const [i, size] of [IPAD, IPHONE].entries()) {
        await page.setViewportSize(size);
        await page.goto('/#/settings');
        await page.locator('.tab', { hasText: 'Kalender' }).click();
        const before = i === 0 ? 'Alter Name' : 'Neuer Name 0';
        const after = `Neuer Name ${i}`;
        const row = page.locator('.cal-acc', { hasText: before });
        // Adresse gibt es nicht: verständlicher Hinweis statt „getaddrinfo ENOTFOUND …“
        await expect(row.locator('.err-text')).toContainText('Server nicht erreichbar');
        await expect(row).not.toContainText('ENOTFOUND');
        const edit = row.getByRole('button', { name: 'Bearbeiten' });
        await expect(edit).toBeVisible(); // 40 px sichtbar, Tippfläche 44 px über touch.css (.sm-icon)
        await edit.click();
        const form = page.getByRole('form', { name: `${before} bearbeiten` });
        await expect(form.getByLabel('Name')).toHaveValue(before);
        // der alte Link steht nie im Formular
        await expect(form.getByLabel(/Neuer Kalender-Link/)).toHaveValue('');
        await form.getByLabel('Name').fill(after);
        const box = (await page.locator('.cal-acc-box', { has: form }).boundingBox())!;
        expect(box.x + box.width, 'passt in die Breite').toBeLessThanOrEqual(size.width);
        await page.locator('.cal-acc-box', { has: form }).screenshot({ path: `test-results/kalender-bearbeiten-${size.width}.png` });
        await form.getByRole('button', { name: 'Speichern' }).click();
        await expect(form).toHaveCount(0);
        await expect(page.locator('.cal-acc', { hasText: after })).toBeVisible();
        const list = (await page.request.get('/api/calendars').then((r) => r.json())) as { id: string; account: string; name: string }[];
        expect(list.find((c) => c.id === cal.id)).toMatchObject({ account: after, name: after });
      }
      // Entfernen steckt jetzt im Bearbeiten (statt Mülleimer in der Zeile)
      await page.locator('.cal-acc', { hasText: 'Neuer Name 1' }).getByRole('button', { name: 'Bearbeiten' }).click();
      await page.getByRole('form', { name: 'Neuer Name 1 bearbeiten' }).getByRole('button', { name: 'Entfernen' }).click();
      await expect(page.locator('.cal-acc', { hasText: 'Neuer Name 1' })).toHaveCount(0);
    } finally {
      await adminApi(`/calendars/${cal.id}`, undefined, 'DELETE');
    }
  });

  test('Kalender einer Person gehört ohne Auswahl dieser Person – kein „Alle“', async ({ page }) => {
    const members = (await adminApi('/members', undefined, 'GET')) as { id: string; name: string }[];
    const owner = members.find((m) => m.name === 'Nutzer 1')!;
    const cal = (await adminApi('/calendars', {
      provider: 'ics',
      url: 'https://verein.example/eigen.ics',
      account: 'Eigener',
      memberId: owner.id,
    })) as { id: string };
    await adminApi(`/calendars/${cal.id}`, { memberIds: [] }, 'PATCH'); // Zustand wie bei alten Einträgen: nichts gewählt
    try {
      await page.setViewportSize(IPAD);
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Kalender' }).click();
      const person = page.getByRole('region', { name: 'Kalender von Nutzer 1' });
      await person.getByRole('button', { name: /Für wen\?$/ }).click();
      const who = person.getByRole('group', { name: 'Für wen: Eigener' });
      await expect(who.getByRole('button', { name: 'Nutzer 1' })).toHaveAttribute('aria-pressed', 'true');
      await expect(who.getByRole('button', { name: 'Alle' })).toHaveCount(0);
      await person.screenshot({ path: 'test-results/kalender-person-ipad.png' });
    } finally {
      await adminApi(`/calendars/${cal.id}`, undefined, 'DELETE');
    }
  });

  test('Gmail ohne Server-Zugang: direkt zum Google-Link (nur lesen), Anleitung klickbar', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Kalender' }).click();
    await page
      .getByRole('region', { name: 'Kalender von Nutzer 1' })
      .getByRole('button', { name: /Kalender verbinden/ })
      .click();
    await page.getByRole('button', { name: /Google \/ Gmail/ }).click();
    await expect(page.locator('.seg button.on')).toHaveText('Gmail / Google');
    await expect(page.getByRole('link', { name: 'calendar.google.com' })).toHaveAttribute('href', 'https://calendar.google.com');
    // Anleitung als gut sichtbarer Hinweis mit Info-Zeichen; Outlook nennt das Menü „Geteilte Kalender“
    const howTo = page.getByRole('note', { name: 'So findest du den Link' });
    await expect(howTo.locator('svg')).toBeVisible();
    await page.locator('.seg button', { hasText: 'Outlook' }).click();
    await expect(howTo).toContainText('Geteilte Kalender');
  });

  test('Geburtsdatum an der Person zeigt das Alter', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 3/ }).click();
    const born = now().getFullYear() - 7;
    await page.getByLabel('Geburtstag', { exact: true }).fill(`${born}-01-01`);
    await page.getByLabel('Geburtstag', { exact: true }).blur();
    await expect(page.getByRole('button', { name: /Nutzer 3/ })).toContainText('7 Jahre');
  });

  test('Sicherung am zweiten Ort: Stand unter „Verwaltung“, Hinweis bei Problem führt dorthin', async ({ page }) => {
    await erweitert(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Verwaltung' }).click();
    await expect(page.locator('.card', { hasText: 'Sicherung am zweiten Ort' })).toContainText('Noch nicht eingerichtet'); // Testserver ohne BACKUP_DIR
    // eingerichtet, aber Ordner fehlt (simuliert)
    const backup: BackupStatus = {
      configured: true,
      dir: '/Volumes/STICK/Kompass',
      lastOkAt: null,
      lastError: 'Ordner für die Sicherung fehlt: /Volumes/STICK/Kompass',
    };
    await page.route('**/api/admin/backup', (r) => r.fulfill({ json: backup }));
    await withProblems(page, () => [backupProblem(backup)!]);
    await page.goto('/#/calendar');
    await page.reload();
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click(); // erster Reiter: alle Hinweise
    const banner = page.getByTestId('problems');
    await expect(banner).toContainText('Sicherung am zweiten Ort klappt nicht');
    await banner.getByRole('button', { name: 'Ansehen' }).click();
    await expect(page.locator('.tab.on')).toHaveText(/Verwaltung/);
    await expect(page.getByTestId('backup-status')).toContainText('Ordner für die Sicherung fehlt');
    await page.screenshot({ path: 'test-results/sicherung-ipad.png' });
  });

  test('Zustand unter „Verwaltung“: Sicherungen und Version je Gerät, veraltetes Gerät fällt auf', async ({ page }) => {
    await erweitert(page);
    for (const [name, size] of [
      ['ipad', IPAD],
      ['iphone', IPHONE],
    ] as const) {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Verwaltung' }).click();
      const card = page.locator('.card', { hasText: 'Zustand' });
      // zugeklappt steht nur das Urteil je Gruppe da, Antippen zeigt die Zeilen
      const heads = card.locator('.status-head');
      await expect(heads).toHaveCount(3);
      if (name === 'ipad') await expect(card.getByTestId('status-device')).toHaveCount(0);
      for (const g of await heads.all()) if ((await g.getAttribute('aria-expanded')) === 'false') await g.click();
      await expect(card).toContainText('Kompass-Rechner');
      await expect(card).toContainText('Tägliche Sicherung');
      // dieses Gerät hat seinen Stand mit den Anfragen gemeldet und ist aktuell
      const mine = card.getByTestId('status-device').filter({ hasText: 'dieses Gerät' });
      await expect(mine).toContainText('Version ');
      await expect(mine).toHaveClass(/\bok\b/);
      // im Test-Browser nicht vom Home-Bildschirm geöffnet
      await expect(mine).toContainText('im Browser');
      // Hintergrundaufgaben: Erinnerungen prüft der Server jede Minute
      await expect(card.getByTestId('status-job').filter({ hasText: 'Erinnerungen prüfen' })).toBeVisible();
      // Größe der Datenbank mit den größten Teilen
      await expect(card.getByTestId('status-storage')).toContainText(/\d+ (KB|MB|Bytes) · .*Sicherungen/);
      // Nutzung je Bereich: nur eingeschaltete (der Stundenplan eines Kindes ist in Gebrauch), von Hand Ausgeschaltetes fehlt
      await expect(card.getByTestId('status-usage').filter({ hasText: 'Schule' })).toContainText('bleibt eingeblendet');
      await expect(card.getByTestId('status-usage').filter({ hasText: 'Vorfreude' })).toHaveCount(0);
      await page.screenshot({ path: `test-results/zustand-${name}.png`, fullPage: true });
    }
    // ein Gerät mit altem Stand (simuliert) wird als veraltet markiert, eines ohne Meldung als unbekannt
    await page.route('**/api/admin/status', async (r) => {
      const real = (await (await r.fetch()).json()) as { devices: unknown[] };
      await r.fulfill({
        json: {
          ...real,
          jobs: [{ key: 'calendars', lastOkAt: new Date(+now() - 2 * 86_400_000).toISOString() }],
          devices: [
            ...real.devices,
            {
              id: 'alt',
              user: 'Flur',
              role: 'display',
              device: 'iPad',
              lastSeenAt: now().toISOString(),
              app: '0.0.1+0000000',
              current: false,
              installed: true,
              push: false,
            },
            {
              id: 'neu',
              user: 'Nutzer 7',
              role: 'member',
              device: null,
              lastSeenAt: now().toISOString(),
              app: null,
              current: false,
              installed: null,
              push: true,
            },
          ],
        },
      });
    });
    await page.reload();
    const card = page.locator('.card', { hasText: 'Zustand' });
    // Gruppen mit einem Hinweis stehen von selbst offen
    await expect(card.locator('.status-head', { hasText: 'Geräte' })).toContainText('1 Hinweis');
    await expect(card.getByTestId('status-device').filter({ hasText: 'Wand-iPad · Flur' })).toContainText('veraltet, am Gerät neu laden');
    await expect(card.getByTestId('status-device').filter({ hasText: 'Gerät · Nutzer 7' })).toContainText('noch nicht gemeldet');
    await expect(card.getByTestId('status-device').filter({ hasText: 'Wand-iPad · Flur' })).toContainText('als App');
    await expect(card.getByTestId('status-device').filter({ hasText: 'Gerät · Nutzer 7' })).toContainText('Erinnerungen an');
    // Kalender seit 2 Tagen nicht geladen ⇒ Achtung
    await expect(card.getByTestId('status-job').filter({ hasText: 'Kalender abgleichen' })).toHaveClass(/\bold\b/);
    await page.screenshot({ path: 'test-results/zustand-veraltet-iphone.png', fullPage: true });
  });

  test('Wetter: bei neuer Einrichtung aus (keine Anfrage nach draußen); eingeschaltet bleibt es an', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const asked: string[] = [];
    await page.route('https://api.open-meteo.com/**', (r) => {
      asked.push(r.request().url());
      return r.abort();
    });
    await page.goto('/#/calendar');
    await expect(page.getByRole('group', { name: 'Wessen Termine anzeigen' })).toBeVisible();
    await expect(page.getByLabel(/Wetter/)).toHaveCount(0);
    expect(asked).toEqual([]);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    await page.getByRole('switch', { name: 'Wetter anzeigen' }).click();
    await expect(page.getByRole('switch', { name: 'Wetter anzeigen' })).toBeChecked();
    await page.reload(); // zuletzt benutzter Reiter bleibt
    await expect(page.getByRole('switch', { name: 'Wetter anzeigen' })).toBeChecked(); // gespeichert
    await expect.poll(() => asked.length).toBeGreaterThan(0);
  });

  test('Aufgaben und Listen abschaltbar: verschwinden aus Leiste, Reitern und „Neu“; der Kalender bleibt', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    const nav = page.locator('.side .nav-btn');
    const chores = page.getByRole('switch', { name: 'Aufgaben', exact: true });
    const lists = page.getByRole('switch', { name: 'Listen', exact: true });
    await expect(chores).toBeChecked(); // anfangs an
    await expect(lists).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Einkaufsliste' })).toBeVisible();
    await chores.click();
    await expect(nav.filter({ hasText: 'Aufgaben' })).toHaveCount(0);
    await expect(page.locator('.tab', { hasText: 'Aufgaben' })).toHaveCount(0);
    await page.locator('.tab', { hasText: 'Kinder' }).click();
    await expect(page.locator('.card h2', { hasText: '„Mein Tag“' })).toHaveCount(0); // baut auf den Aufgaben auf
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    await lists.click();
    await expect(page.getByRole('switch', { name: 'Einkaufsliste' })).toHaveCount(0); // gehört zu den Listen
    await expect(nav.filter({ hasText: 'Listen' })).toHaveCount(0);
    await expect(nav.filter({ hasText: 'Kalender' })).toBeVisible();
    // alte Adresse ⇒ Kalender statt leerer Seite; „Neu“ bietet nur noch den Termin an
    await page.goto('/#/chores');
    await expect(page.getByRole('group', { name: 'Wessen Termine anzeigen' })).toBeVisible();
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    const menu = page.getByRole('group', { name: 'Neu anlegen' });
    await expect(menu.locator('.menu-item')).toHaveText(['Termin']);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(nav.filter({ hasText: 'Aufgaben' })).toHaveCount(0); // gespeichert
    // wieder an: alles zurück
    await page.goto('/#/settings');
    await chores.click();
    await lists.click();
    await expect(nav.filter({ hasText: 'Aufgaben' })).toBeVisible();
    await expect(nav.filter({ hasText: 'Listen' })).toBeVisible();
    await expect(page.locator('.tab', { hasText: 'Aufgaben' })).toBeVisible();
  });

  test('Bildschirm wachhalten lässt sich pro Gerät ausschalten (bleibt nach Neuladen aus)', async ({ page }) => {
    // Wachhalte-Funktion des Browsers durch einen Zaehler ersetzen
    await page.addInitScript(() => {
      const w = window as unknown as { __wl: { requests: number; releases: number } };
      w.__wl = { requests: 0, releases: 0 };
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: async () => {
            w.__wl.requests++;
            const listeners: (() => void)[] = [];
            return {
              addEventListener: (_: string, f: () => void) => listeners.push(f),
              release: async () => {
                w.__wl.releases++;
                listeners.forEach((f) => f());
              },
            };
          },
        },
      });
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
    await expect(row).toContainText('Aus, das Gerät sperrt sich');
    await page.reload();
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    await page.mouse.click(700, 60);
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    expect((await wl()).requests).toBe(0);
  });

  test('Bildschirm wachhalten: gibt das iPad die Sperre frei, holt das nächste Tippen sie zurück', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __wl: { requests: number; drop?: () => void } };
      w.__wl = { requests: 0 };
      Object.defineProperty(navigator, 'wakeLock', {
        configurable: true,
        value: {
          request: async () => {
            w.__wl.requests++;
            const listeners: (() => void)[] = [];
            const drop = () => listeners.forEach((f) => f());
            w.__wl.drop = drop;
            return { addEventListener: (_: string, f: () => void) => listeners.push(f), release: async () => drop() };
          },
        },
      });
    });
    const wl = () => page.evaluate(() => (window as unknown as { __wl: { requests: number } }).__wl.requests);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    const row = page.locator('.set-row', { hasText: 'Bildschirm wachhalten' });
    await expect(row).toContainText('An, der Bildschirm bleibt hell');
    await page.evaluate(() => (window as unknown as { __wl: { drop: () => void } }).__wl.drop()); // System gibt frei
    await expect(row).toContainText('Startet, sobald du den Bildschirm antippst');
    const before = await wl();
    await page.mouse.click(700, 60);
    await expect.poll(wl).toBe(before + 1);
    await expect(row).toContainText('An, der Bildschirm bleibt hell');
  });

  test('Erinnerungen: iPhone in Safari bekommt den Hinweis „Zum Home-Bildschirm“', async ({ page }) => {
    await erweitert(page);
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'userAgent', {
        get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      }),
    );
    await page.setViewportSize(IPHONE);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Erinnerungen$/ }) });
    await expect(card.getByTestId('push-hint')).toContainText('Zum Home-Bildschirm');
    await expect(card.getByRole('button', { name: 'Einschalten' })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/erinnerungen-iphone.png', fullPage: true });
  });

  test('Erinnerungen ein- und ausschalten, Vorlauf wählen', async ({ page }) => {
    await erweitert(page);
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
        subscribe: async (o: { applicationServerKey: Uint8Array }) =>
          (cur = {
            options: o,
            toJSON: () => ({ endpoint: 'https://web.push.apple.com/e2e', keys: k }),
            unsubscribe: async () => {
              cur = null;
              return true;
            },
          }),
      };
      Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', { get: () => pm });
    }, keys);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Erinnerungen$/ }) });
    const here = card.getByRole('switch', { name: 'Erinnerungen auf diesem Gerät' });
    await expect(here).not.toBeChecked();
    await here.click();
    await expect(here).toBeChecked();
    await expect(card).toContainText('Eingeschaltet. Tippe auf „Test senden“');
    await expect(card.locator('.list-item', { hasText: 'dieses Gerät' })).toHaveCount(1);
    await card.getByLabel('Wann erinnern', { exact: true }).selectOption({ label: '1 Std. vorher' });
    await card.getByRole('radio', { name: 'Alle' }).click();
    await expect(card).toContainText('Alle Termine und Aufgaben');
    await card.getByLabel('Wochenvorschau um').fill('09:00');
    await expect(card).toContainText('Sonntags 09:00 Uhr');
    await page.reload();
    await page.locator('.tab', { hasText: 'Konto' }).click();
    await expect(card.getByLabel('Wann erinnern', { exact: true })).toHaveValue('60');
    await page.screenshot({ path: 'test-results/erinnerungen-ipad.png', fullPage: true });
    // nach Neuladen hat der nachgebildete Browser kein Abo mehr -> ehrlich „Ausgeschaltet“, Gerät bleibt in der Liste
    await expect(card.locator('.set-row', { hasText: 'Auf diesem Gerät' })).toContainText('Ausgeschaltet');
    const item = card.locator('.list-item');
    await item.getByRole('button', { name: 'Entfernen' }).click();
    await expect(item).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(item).toHaveCount(1);
    const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/push/subscriptions/'), {
      timeout: 10_000,
    });
    await item.getByRole('button', { name: 'Entfernen' }).click();
    expect((await gone).status()).toBe(200);
    await card.getByLabel('Wann erinnern', { exact: true }).selectOption({ label: '15 Min. vorher' });
    await card.getByRole('radio', { name: 'Meine' }).click();
  });

  for (const [name, size] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`Einstellungen zeigen Version und Git-Stand (${name})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      const v = page.getByTestId('version');
      await v.scrollIntoViewIfNeeded();
      await expect(v).toContainText(/Kompass Version \d+\.\d+(\.\d+)? \([0-9a-f]{7,}\) vom \d{1,2}\.\d{1,2}\.\d{4}/);
      await expect(v.locator('.note')).toHaveCount(0); // App und Server passen zusammen
      await page.screenshot({ path: `test-results/version-${name}.png` });
    });
  }

  test('Version: Hinweis, wenn der Server einen anderen Stand hat (Update nicht durchgelaufen)', async ({ page }) => {
    await page.route('**/api/health', (r) =>
      r.fulfill({ json: { ok: true, version: '0.0.1', commit: 'deadbee', date: null, startedAt: '' } }),
    );
    await page.setViewportSize(IPHONE);
    await page.goto('/#/settings');
    const v = page.getByTestId('version');
    await v.scrollIntoViewIfNeeded();
    await expect(v.locator('.note')).toContainText('Der Server läuft mit einem anderen Stand: Version 0.0.1 (deadbee)');
    await expect(v.getByRole('button', { name: 'Neu laden' })).toBeVisible();
    // Hinweis statt Fehler (Messing), Befehl für den Linux-Server statt „am Mac“ (Verwalter)
    await expect(v.locator('.note.warn')).toContainText('kompass-update');
    await expect(v).not.toContainText('Mac');
    await page.screenshot({ path: 'test-results/version-abweichung.png' });
  });

  // Schmal: Auswahl unter dem Titel, volle Breite; ganze Wörter gehen vor – lieber eine zweite Reihe als „2 Woc…“ (src/styles/settings.css)
  test('Einstellungen am iPhone: Auswahl mit vielen Optionen höchstens zwei Reihen, volle Breite', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    await settled(page); // erst messen, wenn der Reiter eingeblendet ist (unterwegs 43,9999 statt 44 px)
    for (const title of ['Startansicht']) {
      const row = page.locator('.set-row', { has: page.locator('b', { hasText: new RegExp(`^${title}(Alle Geräte)?$`) }) });
      const tops = await row.locator('.seg button').evaluateAll((bs) => bs.map((b) => Math.round(b.getBoundingClientRect().top)));
      expect(new Set(tops).size, `${title}: höchstens zwei Reihen`).toBeLessThanOrEqual(2);
      const [seg, card] = [await row.locator('.seg').boundingBox(), await page.locator('.card', { has: row }).boundingBox()];
      expect(seg!.x + seg!.width).toBeLessThanOrEqual(card!.x + card!.width);
      expect(seg!.width).toBeGreaterThan(card!.width * 0.8);
    }
    await expect(page.locator('.set-row', { hasText: 'Bildschirm wachhalten' }).getByRole('switch')).toBeVisible();
    // Touch-first: jeder Auswahlknopf mind. 44 px hoch
    const heights = await page.locator('.pane .seg button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  });

  for (const [name, size] of [
    ['ipad', IPAD],
    ['iphone', IPHONE],
  ] as const) {
    test(`Kinder (${name}): PIN am Wand-iPad gesperrt ⇒ Hinweis mit „Sperre aufheben“, danach weg`, async ({ page }) => {
      await page.setViewportSize(size);
      let locked = 5 * 60_000;
      await page.route('**/api/pin', async (r) => {
        if (r.request().method() !== 'GET') return r.fallback();
        const res = await r.fetch();
        await r.fulfill({ response: res, json: { ...((await res.json()) as object), locked } });
      });
      await page.route('**/api/pin/reset-lock', (r) => {
        locked = 0;
        return r.fallback();
      });
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Kinder' }).click();
      const row = page.locator('.set-row', { hasText: 'PIN am Wand-iPad gesperrt' });
      await expect(row).toContainText('noch 5 Min.');
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/pin-sperre-${name}.png` });
      const btn = row.getByRole('button', { name: 'Sperre aufheben' });
      // sichtbar 38 px, Tippfläche per ::before auf 44 px erweitert (src/styles/touch.css)
      expect(
        await btn.evaluate((b) => parseFloat(getComputedStyle(b, '::before').height) || b.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44);
      await btn.click();
      await expect(page.getByText('Sperre aufgehoben')).toBeVisible();
      await expect(row).toHaveCount(0);
    });
  }

  test('Verwaltung: Login für ein Kind zeigt eine Warnung (Kinder haben keine eigene Rolle)', async ({ page }) => {
    await erweitert(page);
    const kid = (await adminApi('/members', { name: 'Kind 9' })) as { id: string };
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Verwaltung' }).click();
    const card = page.locator('.card', { has: page.locator('h2', { hasText: /^Neues Login$/ }) });
    const warn = card.getByTestId('kid-login-warn');
    await expect(card.getByLabel('Person')).toHaveCount(0); // Formular erst nach dem Tipp
    await card.getByRole('button', { name: 'Anlegen', exact: true }).click();
    await expect(warn).toHaveCount(0);
    await card.getByLabel('Person').selectOption(kid.id);
    await expect(warn).toContainText('Kind 9 zählt als Kind');
    await expect(warn).toContainText('Eltern-PIN');
    await card.screenshot({ path: 'test-results/kind-login-warnung-ipad.png' });
    await card.getByLabel('Rolle').selectOption('display');
    await expect(warn).toHaveCount(0);
    await adminApi(`/members/${kid.id}`, undefined, 'DELETE');
  });

  test('Verwaltung: „Abmelden“ beim eigenen Login meldet auch dieses Gerät ab', async ({ browser }) => {
    const u = (await adminApi('/users', {
      username: 'nutzer9',
      displayName: 'Nutzer 9',
      role: 'admin',
      password: 'nutzer9-passwort-1',
      memberId: null,
      createPerson: false,
    })) as { id: string };
    const ctx = await browser.newContext({ viewport: IPAD, storageState: { cookies: [], origins: [] } }); // eigenes Login, nicht das des Admins
    const page = await ctx.newPage();
    await preparePage(page);
    await erweitert(page);
    await page.goto('/');
    await page.evaluate(() =>
      fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'nutzer9', password: 'nutzer9-passwort-1' }),
      }),
    );
    await page.goto('/#/settings');
    await page.reload(); // nur der Hash wechselt sonst – die App muss die neue Anmeldung lesen
    await page.locator('.tab', { hasText: 'Verwaltung' }).click();
    await expect(page.locator('.list-item', { hasText: '(du)' })).toContainText('@nutzer9');
    await page.locator('.list-item', { hasText: '(du)' }).getByRole('button', { name: 'Abmelden' }).click();
    await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
    await ctx.close();
    await adminApi(`/users/${u.id}`, undefined, 'DELETE');
  });

  test('Einstellungen: Konto immer da, „Erweitert“ zeigt Verwaltung; Abmelden zuletzt; API-Schlüssel unter „Verwaltung“', async ({
    page,
  }) => {
    for (const size of [IPAD, IPHONE]) {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      const adv = page.getByRole('switch', { name: 'Erweiterte Einstellungen' });
      await expect(adv).toBeVisible(); // auch am iPhone erreichbar
      if ((await adv.getAttribute('aria-checked')) === 'true') await adv.click();
      // ohne „Erweitert“: alle Reiter samt eigenem Konto, nur keine Verwaltung
      await expect(page.locator('.tab')).toHaveText([/Anzeige/, /Aufgaben/, /Familie/, /Funktionen/, /Kalender/, /Kinder/, /Konto/]);
      await adv.click();
      await expect(page.locator('.tab')).toHaveText([
        /Anzeige/,
        /Aufgaben/,
        /Familie/,
        /Funktionen/,
        /Kalender/,
        /Kinder/,
        /Konto/,
        /Verwaltung/,
      ]);
      if (size === IPHONE) await page.screenshot({ path: 'test-results/erweitert-iphone.png' });
    }
    await page.setViewportSize(IPAD);
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    await expect(page.getByRole('switch', { name: 'Essensplaner' })).toHaveCount(0);
    await page.locator('.tab', { hasText: 'Konto' }).click();
    await expect(page.getByText('API-Schlüssel')).toHaveCount(0);
    const logout = page.getByTestId('logout');
    const cards = await page.locator('.pane .card').evaluateAll((cs) => Math.max(...cs.map((c) => c.getBoundingClientRect().bottom)));
    expect((await logout.boundingBox())!.y).toBeGreaterThan(cards); // nach allen Karten
    expect((await logout.boundingBox())!.width).toBeLessThanOrEqual(320); // am iPad nicht bildschirmbreit
    await page.locator('.tab', { hasText: 'Verwaltung' }).click();
    await expect(page.locator('.card h2', { hasText: 'API-Schlüssel' })).toBeVisible();
  });

  test('Anzeige nach Themen: Gerät oben, Familie darunter mit Schild „Alle Geräte“; Design nur einmal', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    await expect(page.locator('.pane .card h2')).toHaveText(['Design', 'Navigation', 'Startseite', 'Kalender', 'Nachts', 'Bildschirm']);
    // jede Einstellung genau einmal (früher: Design und Ruhezeit je zweimal, in „Für alle Geräte“ und „Nur dieses Gerät“)
    for (const t of ['Für alle Geräte', 'Nur dieses Gerät']) await expect(page.locator('.card h2', { hasText: t })).toHaveCount(0);
    for (const t of ['Startansicht', 'Ruhezeit', 'Uhr mit Sekunden', 'Von selbst zurückspringen']) {
      await expect(page.locator('.set-row', { hasText: t }).first().locator('.scope')).toHaveText('Alle Geräte');
    }
    for (const t of ['Größe im Kalender', 'Bildschirm wachhalten'])
      await expect(page.locator('.set-row', { hasText: t }).locator('.scope')).toHaveCount(0);
    // Design: nur Hell, Dunkel, Auto – eine Einstellung für alle Geräte (kein „Familie“ je Gerät mehr, 18.12.2026)
    const tiles = page.getByRole('radiogroup', { name: 'Design' });
    await expect(tiles.getByRole('radio')).toHaveText(['Hell', 'Dunkel', 'Auto']);
    await expect(page.getByRole('radio', { name: 'Familie' })).toHaveCount(0);
    await expect(page.locator('.set-row', { hasText: /Design der Familie|Startansicht der Familie/ })).toHaveCount(0);
    await tiles.getByRole('radio', { name: 'Dunkel' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect.poll(async () => ((await adminApi('/settings', undefined, 'GET')) as { theme: string }).theme).toBe('dark'); // gespeichert für alle
    await tiles.getByRole('radio', { name: 'Auto' }).click();
    await expect(tiles.getByRole('radio', { name: 'Auto' })).toHaveAttribute('aria-checked', 'true');
    // „Uhr“ und „Von selbst zurückspringen“ stehen nicht unter „Funktionen“, die Startansicht nicht unter „Kalender“
    await page.locator('.tab', { hasText: 'Funktionen' }).click();
    await expect(page.getByRole('switch', { name: 'Uhr mit Sekunden' })).toHaveCount(0);
    await page.locator('.tab', { hasText: 'Kalender' }).click();
    await expect(page.locator('.set-row', { hasText: 'Startansicht' })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/anzeige-themen-ipad.png' });
  });

  test('Auto dunkel: Uhrzeit per Auswahl statt Tastatur, bleibt nach Neuladen', async ({ page }) => {
    for (const size of [IPAD, IPHONE]) {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Anzeige' }).click();
      await page.getByRole('radiogroup', { name: 'Design' }).getByRole('radio', { name: 'Auto' }).click();
      const row = page.locator('.set-row', { hasText: 'Dunkles Design' });
      await expect(row.getByRole('spinbutton')).toHaveCount(0); // kein Zahlenfeld mit iOS-Tastatur mehr
      const from = row.getByRole('combobox', { name: 'Dunkles Design von' });
      await expect(from.locator('option')).toHaveCount(24);
      await from.selectOption({ label: '21:00' });
      await page.screenshot({ path: `test-results/auto-dunkel-${size.width}.png` });
    }
    await page.reload();
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    await expect(page.getByRole('combobox', { name: 'Dunkles Design von' })).toHaveValue('21');
    await adminApi('/settings', { autoDark: { from: 20, to: 7 } }, 'PUT');
  });

  test('Schulferien: Bundesländer als offizielle Kürzel, voller Name für Vorlesen', async ({ page }) => {
    for (const size of [IPAD, IPHONE]) {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Kalender' }).click();
      const sw = page.getByRole('switch', { name: 'Schulferien anzeigen' });
      if ((await sw.getAttribute('aria-checked')) !== 'true') await sw.click();
      const group = page.getByRole('group', { name: 'Schulferien-Bundesländer' });
      await expect(group.locator('button')).toHaveCount(16);
      await expect(group.locator('button').first()).toHaveText('BW');
      await expect(group.getByRole('button', { name: 'Baden-Württemberg' })).toBeVisible();
      const rows = await group
        .locator('button')
        .evaluateAll((bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size);
      expect(rows, 'gleichmäßige Reihen').toBe(size === IPAD ? 2 : 4);
      const h = await group.locator('button').evaluateAll((bs) => Math.min(...bs.map((b) => b.getBoundingClientRect().height)));
      expect(h).toBeGreaterThanOrEqual(44);
    }
  });

  test('Kalender lädt seit Stunden nicht: Punkt am Zahnrad, Hinweis mit „Ansehen“', async ({ page }) => {
    const twoHours = new Date(+noon() - 3 * 3600_000).toISOString(); // „vor 3 Stunden“ nach der Uhr im Browser
    const broken = {
      id: 'x',
      name: 'Schule',
      account: 'schule.ics',
      provider: 'ics' as const,
      memberId: null,
      memberIds: [],
      enabled: true,
      lastSync: twoHours,
      lastError: 'HTTP 404',
      lastErrorKind: 'notFound' as const,
    };
    await page.route('**/api/calendars', async (r) => {
      const res = await r.fetch();
      const list = await res.json();
      await r.fulfill({ json: [...list, broken] });
    });
    await withProblems(page, () => findProblems([broken], [], +noon()));
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.getByRole('button', { name: 'Einstellungen – etwas klappt nicht' })).toHaveClass(/has-dot/);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    const line = page.getByTestId('problems-line');
    await expect(line).toContainText('„schule.ics“ lädt nicht'); // auf anderen Reitern nur eine Zeile …
    await expect(line).toContainText('Kalender');
    await line.click(); // … die direkt zum passenden Reiter führt, nicht über „Anzeige“ im Kreis
    await expect(page.locator('.tab.on')).toHaveText(/Kalender/);
    const here = page.getByTestId('problems');
    await expect(here).toContainText('„schule.ics“ lädt nicht'); // hier ganz, ohne „Ansehen“ zurück
    await expect(here.getByRole('button', { name: 'Ansehen' })).toHaveCount(0);
    await expect(page.getByTestId('problems-line')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/problem-ipad.png' });
  });

  test('Mac schlief: verpasste Erinnerungen und Ruhezustand als Hinweis oben in den Einstellungen (ohne Knopf)', async ({ page }) => {
    const to = new Date(+noon() - 3600_000).toISOString();
    const from = new Date(+noon() - 10 * 3600_000).toISOString();
    const health: ReminderHealth = { sleepMinutes: 10, pause: { from, to, missed: 3 }, devices: 1 };
    await page.route('**/api/push/health', (r) => r.fulfill({ json: health }));
    await withProblems(page, () => sleepProblems(health, +noon(), TZ));
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.getByRole('button', { name: 'Einstellungen – etwas klappt nicht' })).toHaveClass(/has-dot/);
    await page.goto('/#/settings');
    const banner = page.getByTestId('problems');
    await expect(banner).toContainText('3 Erinnerungen verpasst');
    await expect(banner).toContainText('Kompass-Rechner schläft nach 10 Min. ein');
    await expect(banner.getByRole('button')).toHaveCount(0);
  });

  test('Ausfälle: Gerät bekommt nichts, Prüfung scheitert, Schulferien fehlen – Hinweise oben (iPad, iPhone)', async ({ page }) => {
    const since = new Date(+noon() - 2 * 3600_000).toISOString();
    const health: ReminderHealth = {
      sleepMinutes: null,
      pause: null,
      devices: 1,
      failing: [
        { device: 'iPhone', owner: 'Nutzer 1', since, lastAt: since, reason: 'Push-Dienst antwortet 403', kind: 'rejected', count: 1 },
      ],
      checkError: { since, message: 'Prüfung abgebrochen' },
    };
    await page.route('**/api/push/health', (r) => r.fulfill({ json: health }));
    await withProblems(page, () => [
      ...deliveryProblems(health, +noon(), TZ),
      holidayProblem({ schoolMissing: true, error: 'getaddrinfo ENOTFOUND', errorKind: 'network', fetchedAt: null })!,
    ]);
    for (const [name, size] of [
      ['ipad', IPAD],
      ['iphone', IPHONE],
    ] as const) {
      await page.setViewportSize(size);
      await page.goto('/#/settings');
      const banner = page.getByTestId('problems');
      await expect(banner).toContainText('Erinnerungen kommen auf „iPhone“ (Nutzer 1) nicht an');
      await expect(banner).toContainText('Erinnerungen werden gerade nicht geprüft');
      await expect(banner).toContainText('Schulferien fehlen');
      await expect(banner.getByRole('button', { name: 'Ansehen' })).toHaveCount(2); // Ferien → Kalender, Erinnerungen → Konto
      await expect(banner).not.toContainText('403'); // kein Statuscode
      await page.screenshot({ path: `test-results/ausfaelle-${name}.png` });
    }
    // auf „Kalender“: Ferien-Hinweis ganz (hier zu beheben), die übrigen als eine Zeile nach „Anzeige“; „Ansehen“ beim Gerät führt zum Konto
    await page.locator('.tab', { hasText: 'Kalender' }).click();
    await expect(page.getByTestId('problems')).toContainText('Schulferien fehlen');
    const line = page.getByTestId('problems-line');
    await expect(line).toContainText('2 Hinweise');
    expect((await line.boundingBox())!.height).toBeLessThan(80);
    await page.screenshot({ path: 'test-results/ausfaelle-zeile.png' });
    await line.click();
    await expect(page.locator('.tab.on')).toContainText('Anzeige');
    await page
      .getByTestId('problems')
      .locator('.problem', { hasText: 'Erinnerungen kommen' })
      .getByRole('button', { name: 'Ansehen' })
      .click();
    await expect(page.locator('.tab.on')).toContainText('Konto');
  });

  test('Ausfall-Hinweis erscheint am dauerhaft offenen Gerät von selbst, sobald die Schonfrist um ist', async ({ page }) => {
    const start = new Date(+noon());
    await page.clock.install({ time: start });
    const since = new Date(+start - 60_000).toISOString(); // Prüfung scheitert seit 1 Min. – noch in der Schonfrist (5 Min.)
    const health: ReminderHealth = {
      sleepMinutes: null,
      pause: null,
      devices: 1,
      failing: [],
      checkError: { since, message: 'Prüfung abgebrochen' },
    };
    let at = +start; // Zeit, zu der der Server die Schonfrist bewertet
    await withProblems(page, () => deliveryProblems(health, at, TZ));
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await expect(page.locator('.tab', { hasText: 'Funktionen' })).toBeVisible();
    await expect(page.getByText('Erinnerungen werden gerade nicht geprüft')).toHaveCount(0);
    at += 5 * 60_000;
    await page.clock.runFor(61_000); // ohne Neuladen: die App fragt jede Minute
    await expect(page.getByTestId('problems')).toContainText('Erinnerungen werden gerade nicht geprüft');
  });

  test('Anleitung „Wand-iPad einrichten“ auch später unter Kinder → Wand-iPad', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Kinder' }).click();
    await page.getByRole('button', { name: 'Anleitung' }).click();
    await expect(page.getByRole('dialog', { name: 'Wand-iPad einrichten' })).toContainText('Geführter Zugriff');
  });

  test('Kompass aufs Handy: QR-Code am iPad, am iPhone nur die Schritte', async ({ page }) => {
    await erweitert(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    const card = page.locator('.card', { hasText: 'Kompass aufs Handy' });
    await expect(card.getByTestId('qr')).toBeVisible();
    await expect(card.locator('.num-steps li')).toHaveCount(4);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/handy-ipad.png' });
  });

  test('Einstellungen: zuerst „Anzeige“, danach der zuletzt benutzte Reiter; ausgeblendeter Reiter ⇒ wieder der erste', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await expect(page.locator('.tab.on')).toHaveText(/Anzeige/);
    const adv = page.getByRole('switch', { name: 'Erweiterte Einstellungen' });
    await expect(adv).toHaveAttribute('aria-checked', 'false'); // „Erweitert“ ist anfangs aus
    await expect(page.locator('.tab', { hasText: 'Verwaltung' })).toHaveCount(0);
    await adv.click();
    await page.locator('.tab', { hasText: 'Verwaltung' }).click();
    // zum Kalender und zurück: wieder „Verwaltung“ (auch nach Neuladen)
    await page.goto('/#/calendar');
    await page.goto('/#/settings');
    await expect(page.locator('.tab.on')).toHaveText(/Verwaltung/);
    await page.reload();
    await expect(page.locator('.tab.on')).toHaveText(/Verwaltung/);
    await adv.click(); // aus ⇒ Verwaltung verschwindet ⇒ der erste Reiter
    await expect(page.locator('.tab.on')).toHaveText(/Anzeige/);
    // früher „Allgemein“ gemerkt ⇒ heute „Funktionen“
    await page.evaluate(() => localStorage.setItem('pk.settingsTab', 'general'));
    await page.reload();
    await expect(page.locator('.tab.on')).toHaveText(/Funktionen/);
    // gemerkter Reiter aus früheren Versionen (z. B. „Stundenplan“) ⇒ der heutige („Kinder“)
    await page.evaluate(() => localStorage.setItem('pk.settingsTab', 'school'));
    await page.reload();
    await expect(page.locator('.tab.on')).toHaveText(/Kinder/);
  });

  test('Person entfernen lässt sich rückgängig machen', async ({ page }) => {
    await page.clock.install({ time: noon() }); // Frist für „Rückgängig“ vorspulen statt 6,5 s zu warten
    await trackFetches(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 2/ }).click();
    await page.getByRole('button', { name: 'Person entfernen' }).click();
    await expect(page.getByRole('button', { name: /Nutzer 2/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByRole('button', { name: /Nutzer 2/ })).toBeVisible();
    await page.clock.runFor(UNDO_MS + 500);
    expect(await fetchCount(page, /^DELETE \/api\/members\//), 'nach Ablauf der Frist nichts gelöscht').toBe(0);
    const members = await page.request.get('/api/members').then((r) => r.json());
    expect(members.map((m: { name: string }) => m.name)).toContain('Nutzer 2');
  });

  test('Konto: eigenes Profil ohne „Person entfernen“, Geräte heißen „iPhone“ statt Browser-Text', async ({ browser }) => {
    // Eigene Anmeldung als iPhone (Browser-Text beim Login), damit „Angemeldete Geräte“ einen echten Eintrag hat
    const ctx = await browser.newContext({
      baseURL: `http://localhost:${E2E_PORT}`,
      locale: 'de-DE',
      timezoneId: 'Europe/Berlin',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      viewport: IPHONE,
    });
    const page = await ctx.newPage();
    await preparePage(page);
    await erweitert(page);
    await page.request.post('/api/auth/login', {
      data: { username: 'nutzer1', password: 'geheim-passwort-1' },
      headers: { Origin: `http://localhost:${E2E_PORT}` },
    });
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Konto' }).click();
    const profile = page.locator('.card', { has: page.locator('h2', { hasText: 'Mein Profil' }) });
    await expect(profile).toContainText('Angemeldet als @nutzer1');
    await profile.locator('.person-head').click(); // Karte ist erst zugeklappt
    await expect(profile.getByLabel('Name', { exact: true })).toBeVisible();
    await expect(profile.getByRole('button', { name: 'Person entfernen' })).toHaveCount(0);
    const devices = page.locator('.card', { has: page.locator('h2', { hasText: 'Angemeldete Geräte' }) });
    await expect(devices.locator('.list-item', { hasText: 'dieses Gerät' })).toContainText('iPhone');
    await expect(devices).not.toContainText('Mozilla');
    await ctx.close();
  });

  test('Großes Handyfoto (über 2 MB): Ausschnitt wählen, verkleinert hochladen; kaputte Datei ⇒ klarer Hinweis', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Familie' }).click();
    await page.getByRole('button', { name: /Nutzer 2/ }).click();
    // Querformat 3000×2000 mit Rauschen ⇒ JPG mit ca. 3 MB (wie ein Handyfoto, größer als das Server-Limit)
    const b64 = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 3000;
      c.height = 2000;
      const x = c.getContext('2d')!;
      const d = x.createImageData(3000, 2000);
      for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
      x.putImageData(d, 0, 0);
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.7));
      return new Promise<string>((r) => {
        const f = new FileReader();
        f.onload = () => r(String(f.result).split(',')[1] ?? '');
        f.readAsDataURL(blob);
      });
    });
    const big = Buffer.from(b64, 'base64');
    expect(big.length).toBeGreaterThan(2 * 1024 * 1024);
    const file = page.locator('.person input[type=file]');
    await file.setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: big });
    const dlg = page.getByRole('dialog', { name: 'Foto zuschneiden' });
    await expect(dlg).toBeVisible();
    await dlg.getByLabel('Vergrößern').fill('2');
    const stage = dlg.locator('.crop-stage');
    const box = (await stage.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    const put = page.waitForResponse((r) => r.url().includes('/photo') && r.request().method() === 'PUT');
    await dlg.getByRole('button', { name: 'Übernehmen' }).click();
    const res = await put;
    expect(res.status()).toBe(200);
    expect(Number(res.request().headers()['content-length'] ?? (await res.request().postDataBuffer())?.length)).toBeLessThan(200_000);
    await expect(dlg).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Foto ändern' })).toBeVisible();
    await expect(page.locator('.person .emojis .on')).toHaveCount(0); // mit Foto: Symbol nicht als gewählt umrandet
    expect(errors.filter((e) => /Content Security Policy/.test(e))).toEqual([]);

    // Keine Bilddatei ⇒ verständlicher Hinweis statt „hat nicht geklappt“
    await file.setInputFiles({ name: 'kaputt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein Bild') });
    await expect(page.getByRole('alert')).toHaveText(/lässt sich nicht öffnen/);
    await page
      .getByRole('button', { name: 'Entfernen', exact: true })
      .and(page.getByText('Entfernen', { exact: true }))
      .click();
    await expect(page.getByRole('button', { name: 'Foto wählen' })).toBeVisible();
    await expect(page.locator('.person .emojis .on')).toHaveCount(1); // ohne Foto wieder sichtbar gewählt
  });

  test('Person mit Foto: überall das Foto statt des alten Symbols (Farbauswahl, To-Do-Liste)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/lists');
    const png = [...readFileSync(join(import.meta.dirname, 'fixtures', 'tile.png'))];
    await page.evaluate(async (bytes) => {
      await fetch('/api/members/m-2', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji: '🌸' }),
      });
      await fetch('/api/members/m-2/photo', { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: new Uint8Array(bytes) });
      await fetch('/api/todos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Fototest', list: 'todo', memberId: 'm-2', repeat: 'none' }),
      });
    }, png);
    try {
      await page.reload();
      const row = page.locator('.item', { hasText: 'Fototest' });
      await expect(row.locator('.who img.photo')).toBeVisible();
      await expect(row).not.toContainText('🌸');
      await page.goto('/#/settings');
      await page.locator('.tab', { hasText: 'Familie' }).click();
      await page.getByRole('button', { name: /Nutzer 1/ }).click();
      const taken = page.locator('.person .color-opt .taken');
      await expect(taken.locator('img.photo')).toHaveCount(1); // Farbe von Nutzer 2: Foto statt 🌸
      await expect(page.locator('.person .colors')).not.toContainText('🌸');
      await page.screenshot({ path: 'test-results/foto-statt-symbol-ipad.png' });
    } finally {
      await page.evaluate(async () => {
        await fetch('/api/members/m-2/photo', { method: 'DELETE' });
        await fetch('/api/members/m-2', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emoji: '' }),
        });
        const ts = (await fetch('/api/todos').then((r) => r.json())) as { id: string; title: string }[];
        await Promise.all(ts.filter((t) => t.title === 'Fototest').map((t) => fetch(`/api/todos/${t.id}`, { method: 'DELETE' })));
      });
    }
  });

  test('iPhone: Umschalter in den Einstellungen lesbar, „2 Wochen“ ganz', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    const seg = page.locator('.set-row', { hasText: 'Startansicht' }).first().locator('.seg');
    await expect(seg.getByRole('radio', { name: '2 Wochen' })).toBeVisible();
    const cut = await seg
      .locator('button')
      .evaluateAll((bs) =>
        bs.filter((b) => b.scrollWidth > b.clientWidth || parseFloat(getComputedStyle(b).fontSize) < 14).map((b) => b.textContent),
      );
    expect(cut).toEqual([]);
    await page.screenshot({ path: 'test-results/einstellungen-umschalter-iphone.png' });
  });
});
