// „Für wen?“ bei Google-Terminen: Auswahl im Termin-Fenster, gespeichert nur in Kompass (Google bekommt nichts).
// Ohne echtes Google-Konto: Konto und Termin werden im Browser untergeschoben, der Server-Teil ist in server/sync/people.test.ts geprüft.
import type { Page } from '@playwright/test';
import { test, expect, auth, IPAD, IPHONE, chooseView, freshData } from './helpers.ts';
import { now } from './clock.ts';

freshData();

const at = (h: number, m: number) => {
  const d = now();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

async function fakeGoogle(page: Page) {
  const account = {
    id: 'acc1',
    memberId: 'm-1',
    provider: 'google',
    email: 'nutzer1@example.org',
    calendars: [{ id: 'primary', name: 'Hauptkalender', enabled: true, writable: true }],
    defaultCalendarId: 'primary',
    lastSync: null,
    lastError: null,
  };
  let people = ['m-1'];
  const sent: { method: string; url: string; body: unknown }[] = [];
  await page.route('**/api/sync/accounts', (r) => r.fulfill({ json: [account] }));
  await page.route('**/api/sync/events**', (r) => {
    sent.push({ method: r.request().method(), url: r.request().url(), body: r.request().postDataJSON() });
    if (r.request().url().endsWith('/people')) people = (r.request().postDataJSON() as { memberIds: string[] }).memberIds;
    return r.fulfill({ json: { ok: true } });
  });
  await page.route('**/api/events?*', async (r) => {
    const res = await r.fetch();
    const list = (await res.json()) as object[];
    list.push({
      id: 'acc1:g1',
      title: 'Fußball im Stadion',
      start: at(18, 30),
      end: at(20, 30),
      allDay: false,
      memberIds: people,
      origin: 'remote',
      calendarId: 'primary',
      calendarName: 'nutzer1@example.org',
      remote: { accountId: 'acc1', calendarId: 'primary', eventId: 'g1', recurring: false },
    });
    return r.fulfill({ response: res, json: list });
  });
  return sent;
}

test.describe('Für wen? bei Google-Terminen', () => {
  test.use({ storageState: auth('admin') });

  for (const [name, size] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`${name}: Personen wählen, nur in Kompass gespeichert`, async ({ page }) => {
      await page.setViewportSize(size);
      const sent = await fakeGoogle(page);
      await page.goto('/#/calendar');
      if (name === 'iPad') await chooseView(page, 'Woche');
      await page.getByText('Fußball im Stadion').first().click();
      const modal = page.locator('.modal');
      const who = modal.getByRole('group', { name: 'Für wen? (nur in Kompass)' });
      await expect(who).toBeVisible();
      await page.screenshot({ path: `test-results/fuer-wen-${name}.png` });
      await who.getByRole('button', { name: /Nutzer 3/ }).click();
      await modal.getByRole('button', { name: 'Speichern' }).click();
      await expect(modal).toHaveCount(0);
      // Nur die Zuordnung, kein Ändern des Termins bei Google
      expect(sent.map((s) => `${s.method} ${new URL(s.url).pathname}`)).toEqual(['PUT /api/sync/events/people']);
      expect(sent[0]!.body).toMatchObject({ id: 'acc1:g1', end: at(20, 30) });
      expect(new Set((sent[0]!.body as { memberIds: string[] }).memberIds)).toEqual(new Set(['m-1', 'm-3']));
    });
  }

  // Google als Kalender-Link (iCal): Termin-Ansicht statt Formular, Antippen speichert sofort
  test('Kalender-Link: „Für wen?“ in der Ansicht, speichert beim Antippen', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const sent: { url: string; body: unknown }[] = [];
    let people: string[] = [];
    await page.route('**/api/sync/events/people', (r) => {
      sent.push({ url: r.request().url(), body: r.request().postDataJSON() });
      people = (r.request().postDataJSON() as { memberIds: string[] }).memberIds;
      return r.fulfill({ json: { ok: true } });
    });
    await page.route('**/api/events?*', async (r) => {
      const res = await r.fetch();
      const list = (await res.json()) as object[];
      list.push({
        id: 'f1:spiel@test:1',
        title: 'Fußball im Stadion',
        start: at(18, 30),
        end: at(20, 30),
        allDay: false,
        memberIds: people,
        origin: 'feed',
        calendarId: 'f1',
        calendarName: 'Google',
        notes: 'Block C, Reihe 12<br>Ausweis mitbringen',
      });
      return r.fulfill({ response: res, json: list });
    });
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    await page.getByText('Fußball im Stadion').first().click();
    const who = page.locator('.modal').getByRole('group', { name: 'Für wen? (nur in Kompass)' });
    await who.getByRole('button', { name: /Nutzer 1/ }).click();
    await who.getByRole('button', { name: /Nutzer 3/ }).click();
    await expect(who.getByRole('button', { name: /Nutzer 3/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.modal')).toContainText('bitte dort bearbeiten');
    // Beschreibung aus dem Kalender ist als Notiz gekennzeichnet
    const notes = page.locator('.modal .ev-notes');
    await expect(notes.locator('.ev-notes-label')).toHaveText('Notiz');
    await expect(notes.locator('p')).toHaveText('Block C, Reihe 12\nAusweis mitbringen');
    await page.screenshot({ path: 'test-results/fuer-wen-link-iPad.png' });
    expect(sent.map((s) => (s.body as { memberIds: string[] }).memberIds)).toEqual([['m-1'], ['m-1', 'm-3']]);
  });

  // Lange Notiz (z. B. Arzttermin mit Anfahrt und Absage-Link): Fenster wird breiter, kurze bleibt schmal
  test('Kalender-Link: lange Notiz macht das Fenster breiter', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const long =
      'Zugangsinformationen:<br>* Im 1. OG mit Fahrstuhl<br>Um den Termin abzusagen oder zu verschieben, bitte den folgenden Link öffnen:<br>https://termine.example/gast/abc123?herkunft=ics_anhang<br><br>Über den Anbieter';
    await page.route('**/api/events?*', async (r) => {
      const res = await r.fetch();
      const list = (await res.json()) as object[];
      list.push({
        id: 'f1:arzt@test:1',
        title: 'Termin beim Arzt',
        start: at(15, 0),
        end: at(15, 30),
        allDay: false,
        memberIds: [],
        origin: 'feed',
        calendarId: 'f1',
        calendarName: 'Google',
        notes: long,
      });
      list.push({
        id: 'f1:kurz@test:1',
        title: 'Kurzer Termin',
        start: at(19, 0),
        end: at(19, 30),
        allDay: false,
        memberIds: [],
        origin: 'feed',
        calendarId: 'f1',
        calendarName: 'Google',
        notes: 'Ausweis mitbringen',
      });
      return r.fulfill({ response: res, json: list });
    });
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    await page.getByText('Termin beim Arzt').first().click();
    const modal = page.locator('.modal');
    await expect(modal).toHaveClass(/roomy/);
    expect((await modal.boundingBox())!.width).toBeGreaterThan(700);
    await page.screenshot({ path: 'test-results/termin-lange-notiz-iPad.png', animations: 'disabled' });
    await page.keyboard.press('Escape');
    await page.getByText('Kurzer Termin').first().click();
    await expect(page.locator('.modal')).not.toHaveClass(/roomy/);
    expect((await page.locator('.modal').boundingBox())!.width).toBeLessThanOrEqual(560);
  });

  // Serie aus einem Kalender-Link: „Ganze Serie“ speichert die gezeigte Wahl für alle Termine
  test('Kalender-Link: Serie – nur dieser Termin oder ganze Serie', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const sent: { memberIds: string[]; series?: string; scope?: string }[] = [];
    await page.route('**/api/sync/events/people', (r) => {
      sent.push(r.request().postDataJSON() as (typeof sent)[number]);
      return r.fulfill({ json: { ok: true } });
    });
    await page.route('**/api/events?*', async (r) => {
      const res = await r.fetch();
      const list = (await res.json()) as object[];
      list.push({
        id: `f1:training@test:${Date.parse(at(17, 0))}`,
        series: 'f1:training@test',
        title: 'Training im Verein',
        start: at(17, 0),
        end: at(18, 0),
        allDay: false,
        memberIds: [],
        origin: 'feed',
        calendarId: 'f1',
        calendarName: 'Verein',
      });
      return r.fulfill({ response: res, json: list });
    });
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    await page.getByText('Training im Verein').first().click();
    const who = page.locator('.modal').getByRole('group', { name: 'Für wen? (nur in Kompass)' });
    await expect(who.getByRole('radio', { name: 'Nur dieser Termin' })).toHaveAttribute('aria-checked', 'true');
    await who.getByRole('button', { name: /Nutzer 1/ }).click();
    await who.getByRole('radio', { name: 'Ganze Serie' }).click();
    await who.getByRole('button', { name: /Nutzer 3/ }).click();
    await expect.poll(() => sent.length).toBe(3);
    await page.screenshot({ path: 'test-results/fuer-wen-serie-iPad.png' });
    expect(sent.map((s) => [s.scope, s.series])).toEqual([
      ['one', 'f1:training@test'],
      ['series', 'f1:training@test'],
      ['series', 'f1:training@test'],
    ]);
    expect(sent.map((s) => s.memberIds)).toEqual([['m-1'], ['m-1'], ['m-1', 'm-3']]);
  });

  // Zuletzt für die ganze Serie gewählt ⇒ der Termin öffnet wieder mit „Ganze Serie“
  test('Kalender-Link: Serie öffnet wieder mit „Ganze Serie“', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.route('**/api/events?*', async (r) => {
      const res = await r.fetch();
      const list = (await res.json()) as object[];
      list.push({
        id: `f1:training@test:${Date.parse(at(17, 0))}`,
        series: 'f1:training@test',
        peopleScope: 'series',
        title: 'Training im Verein',
        start: at(17, 0),
        end: at(18, 0),
        allDay: false,
        memberIds: ['m-1'],
        origin: 'feed',
        calendarId: 'f1',
        calendarName: 'Verein',
      });
      return r.fulfill({ response: res, json: list });
    });
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    await page.getByText('Training im Verein').first().click();
    const who = page.locator('.modal').getByRole('group', { name: 'Für wen? (nur in Kompass)' });
    await expect(who.getByRole('radio', { name: 'Ganze Serie' })).toHaveAttribute('aria-checked', 'true');
  });
});
