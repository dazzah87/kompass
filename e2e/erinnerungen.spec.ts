// Erinnerungen aus Google: Hinweis oben (Wand-iPad und App), Antippen öffnet den Termin, „×“ blendet aus.
// Ohne echtes Google-Konto: Termine werden im Browser untergeschoben, das Mitlesen ist in server/sync/*.test.ts geprüft.
import type { Page } from '@playwright/test';
import { test, expect, auth, IPAD, IPHONE, adminApi, freshData } from './helpers.ts';
import { now } from './clock.ts';

freshData();

const at = (h: number, m: number) => {
  const d = now();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const tomorrow = (n = 1) => {
  const d = now();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function fakeGoogle(page: Page) {
  const remote = (id: string) => ({
    origin: 'remote',
    calendarId: 'primary',
    calendarName: 'nutzer1@example.org',
    remote: { accountId: 'acc1', calendarId: 'primary', eventId: id, recurring: false },
  });
  await page.route('**/api/events?*', async (r) => {
    const res = await r.fetch();
    const list = (await res.json()) as object[];
    list.push(
      {
        id: 'acc1:g1',
        title: 'Zahnarzt',
        start: at(12, 20),
        end: at(13, 0),
        allDay: false,
        location: 'Praxis',
        memberIds: ['m-1'],
        reminders: [30],
        ...remote('g1'),
      },
      {
        id: 'acc1:g2',
        title: 'Ausflug Zoo',
        start: tomorrow(),
        end: tomorrow(2),
        allDay: true,
        memberIds: [],
        reminders: [900],
        ...remote('g2'),
      },
      // Erinnerung erst um 17:00 – noch kein Hinweis
      {
        id: 'acc1:g3',
        title: 'Elternabend',
        start: at(18, 0),
        end: at(19, 0),
        allDay: false,
        memberIds: [],
        reminders: [60],
        ...remote('g3'),
      },
    );
    return r.fulfill({ response: res, json: list });
  });
}

for (const [who, name, size] of [
  ['admin', 'iPad', IPAD],
  ['admin', 'iPhone', IPHONE],
  ['wall', 'Wand-iPad', IPAD],
] as const) {
  test.describe(`Google-Erinnerungen ${name}`, () => {
    test.use({ storageState: auth(who) });
    test('Hinweis oben, Termin öffnen, ausblenden bleibt nach Neuladen', async ({ page }) => {
      await page.setViewportSize(size);
      await fakeGoogle(page);
      await page.goto('/#/calendar');
      const bars = page.locator('.reminder-bar');
      await expect(bars).toHaveCount(2);
      await expect(bars.nth(0)).toContainText('Zahnarzt · in 20 Min.');
      await expect(bars.nth(1)).toContainText('Ausflug Zoo · morgen');
      await expect(page.locator('.reminder-bars')).not.toContainText('Elternabend');
      await page.screenshot({ path: `test-results/erinnerung-${name}.png` });

      await bars
        .nth(0)
        .getByRole('button', { name: /Zahnarzt/ })
        .first()
        .click();
      const modal = page.locator('.modal');
      await expect(modal.locator('.ev-reminders')).toHaveText('Erinnerung: 30 Min. vorher');
      await page.screenshot({ path: `test-results/erinnerung-termin-${name}.png` });
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);

      await page.getByRole('button', { name: 'Erinnerung „Zahnarzt“ ausblenden' }).click();
      await expect(bars).toHaveCount(1);
      await page.reload();
      await expect(page.locator('.reminder-bar')).toHaveCount(1);
      await expect(page.locator('.reminder-bar')).toContainText('Ausflug Zoo');
    });
  });
}

test.describe('Erinnerung je eigenem Termin', () => {
  test.use({ storageState: auth('admin') });
  for (const [name, size] of [
    ['iPad', IPAD],
    ['iPhone', IPHONE],
  ] as const) {
    test(`${name}: „1 Tag vorher“ wählen, gespeichert, beim Öffnen wieder da; ganztags andere Auswahl`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await page.getByRole('button', { name: 'Neu', exact: true }).click();
      await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
      const dlg = page.getByRole('dialog', { name: 'Neuer Termin' });
      const title = `Elternabend ${name}`;
      await dlg.getByLabel('Titel').fill(title);
      await dlg.getByRole('button', { name: /Wiederholen, (Erinnerung, )?Ort, Notiz/ }).click();
      const pick = dlg.getByLabel('Erinnerung aufs Handy');
      await expect(pick).toHaveValue(''); // wie eingestellt
      await pick.selectOption({ label: '1 Tag vorher' });
      await expect(dlg.locator('.more-toggle')).toContainText('Erinnerung 1 Tag vorher');
      await pick.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/erinnerung-termin-${name}.png` });
      await dlg.getByRole('switch', { name: 'Ganztägig' }).click();
      await expect(pick.locator('option')).toHaveText(['Keine', 'Am Vortag um 18:00', 'Am Vortag um 09:00', '2 Tage vorher um 18:00']);
      await expect(pick).toHaveValue(''); // „1 Tag vorher“ passt ganztags nicht
      await dlg.getByRole('switch', { name: 'Ganztägig' }).click();
      await pick.selectOption({ label: '1 Tag vorher' });
      await dlg.getByRole('button', { name: 'Speichern' }).click();
      await expect(dlg).toHaveCount(0);
      const from = new Date(+now() - 2 * 86400_000).toISOString(),
        to = new Date(+now() + 9 * 86400_000).toISOString();
      const saved = (
        (await adminApi(`/events?from=${from}&to=${to}`, undefined, 'GET')) as {
          id: string;
          title: string;
          local?: { id: string; reminders?: number[] };
        }[]
      ).find((e) => e.title === title);
      try {
        expect(saved?.local?.reminders).toEqual([1440]);
        await page.getByText(title).first().click();
        await expect(page.locator('.modal .more-toggle')).toContainText('Erinnerung 1 Tag vorher');
      } finally {
        if (saved?.local) await adminApi(`/events/${saved.local.id}`, undefined, 'DELETE');
      }
    });
  }
});
