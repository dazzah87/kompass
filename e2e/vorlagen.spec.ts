// „Wie früher“: beim Tippen des Titels in „Neuer Termin“ passende frühere Termine als Knöpfe; Antippen übernimmt
// Titel, Personen, Dauer und Ort (Datum und Beginn bleiben).
import { test, expect, auth, IPAD, adminApi, freshData } from './helpers.ts';
import { now } from './clock.ts';

freshData();

test.describe('Vorschläge aus bisherigen Terminen', () => {
  test.use({ storageState: auth('admin') });

  test('iPad: „Schwi“ tippen, Vorschlag antippen, Formular ist ausgefüllt', { tag: '@safari' }, async ({ page }) => {
    const s = now();
    s.setDate(s.getDate() - 3);
    s.setHours(15, 0, 0, 0);
    const old = (await adminApi('/events', {
      title: 'Schwimmkurs',
      start: s.toISOString(),
      end: new Date(+s + 90 * 60_000).toISOString(),
      allDay: false,
      memberIds: ['m-3'],
      location: 'Hallenbad',
    })) as { id: string };
    try {
      await page.setViewportSize(IPAD);
      await page.goto('/#/calendar');
      await page.getByRole('button', { name: 'Neu', exact: true }).click();
      await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Termin' }).click();
      const dlg = page.getByRole('dialog', { name: 'Neuer Termin' });
      const title = dlg.getByLabel('Titel');
      await title.fill('S');
      const chips = dlg.getByRole('group', { name: 'Wie früher' });
      await expect(chips).toHaveCount(0); // erst ab zwei Zeichen
      await title.fill('Schwi');
      const chip = chips.getByRole('button', { name: /Schwimmkurs/ });
      await expect(chip).toContainText('90 Min · Hallenbad');
      const from = await dlg.getByLabel('Beginn Uhrzeit').inputValue();
      await page.screenshot({ path: 'test-results/vorlagen-ipad.png' });
      await chip.click();
      await expect(title).toHaveValue('Schwimmkurs');
      await expect(chips).toHaveCount(0);
      await expect(dlg.getByRole('group', { name: 'Für wen?' }).getByRole('button', { name: 'Nutzer 3' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect(dlg.getByLabel('Beginn Uhrzeit')).toHaveValue(from); // Beginn bleibt
      const [h, m] = from.split(':').map(Number);
      const end = (h! * 60 + m! + 90) % 1440;
      await expect(dlg.getByLabel('Ende Uhrzeit')).toHaveValue(
        `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`,
      ); // 90 Min übernommen
      await expect(dlg.getByText('Hallenbad')).toBeVisible(); // Kurzfassung unter „Mehr“
    } finally {
      await adminApi(`/events/${old.id}`, undefined, 'DELETE');
    }
  });
});
