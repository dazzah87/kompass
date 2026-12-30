// Lokales (Wichtige Nummern) als Liste mit Details: Notfall als Reiter „Im Notfall“ mit Nummer, sonst „bis … offen“ + Pfeil, Details rechts (iPhone im Fenster);
// Eltern pflegen direkt unter „Nummern“ (Sprechzeiten je Tag, Webseite, Kategorie; Strich-Symbole automatisch statt Emojis), kein Anruf-Knopf; Wand-iPad nur lesen.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, trackFetches, fetchCount, forceTheme } from './helpers.ts';

freshData();

test.describe('Lokales (Nummern)', () => {
  test.beforeAll(async () => {
    await adminApi('/settings', { features: { contacts: true } }, 'PUT');
  });

  test.describe('Eltern', () => {
    test.use({ storageState: auth('admin') });

    test('Vorschläge, eintragen mit Sprechzeiten je Tag + Webseite, Details rechts, ändern, löschen mit Rückgängig', async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 11, 9, 12)); // Freitag 9:12
      await trackFetches(page);
      await page.setViewportSize(IPAD);
      await page.goto('/#/contacts');
      await expect(page.getByText('Noch nichts eingetragen.')).toBeVisible();
      await expect(page.getByRole('button', { name: /Vorschlag übernehmen/ })).toHaveCount(4); // nur im leeren Zustand
      await page.getByRole('button', { name: /Vorschlag übernehmen: Polizei/ }).dblclick(); // Doppel-Tipp ⇒ trotzdem nur einmal
      await expect(page.locator('.ct-row', { hasText: 'Polizei' })).toHaveCount(1);
      expect(await fetchCount(page, /^POST \/api\/contacts$/), 'Doppel-Tipp: nur eine Anfrage').toBe(1);
      expect(((await adminApi('/contacts', undefined, 'GET')) as { phone: string }[]).filter((c) => c.phone === '110')).toHaveLength(1);
      await expect(page.getByRole('button', { name: /Vorschlag übernehmen/ })).toHaveCount(0); // danach keine Vorschlagsleiste mehr
      // Alle Kategorien stehen als Reiter da, auch leere; leerer Reiter sagt, wie man dort einträgt, und wählt die Kategorie im Formular vor
      const cats = page.getByRole('group', { name: 'Kategorien' });
      await expect(cats.getByRole('button')).toHaveCount(6); // Jetzt offen, Alle + Gesundheit, Schule & Kita, Ämter, Im Notfall („Weitere“ nur, wenn belegt)
      await expect(cats.getByRole('button', { name: /Weitere/ })).toHaveCount(0);
      await cats.getByRole('button', { name: /Ämter 0/ }).click();
      await expect(page.locator('.ct-none')).toHaveText('Noch nichts unter „Ämter & Behörden“. Eintragen über das Plus unten → „Lokales“.');
      await page.getByRole('button', { name: 'Neu', exact: true }).click();
      await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Lokales' }).click();
      await expect(page.getByRole('dialog', { name: 'Nummer eintragen' }).getByRole('radio', { name: /Ämter & Behörden/ })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await page.keyboard.press('Escape');
      await cats.getByRole('button', { name: /^Alle/ }).click();
      await adminApi('/contacts', { kind: 'emergency', name: 'Feuerwehr & Notarzt', phone: '112' });
      await adminApi('/contacts', {
        kind: 'emergency',
        name: 'Apotheken-Notdienst',
        phone: '0800 00 22833',
        note: 'Vom Handy ohne Vorwahl: 22833 (max. 69 ct/Min.)',
        website: 'https://www.aponet.de/notdienstsuche',
      });
      // Apotheken-Notdienst: unter Notfall nach den Notrufen, mit Nummer, Details mit Handy-Kurzwahl und Link zur Notdienstsuche
      const apo = page.locator('.ct-group.emergency .ct-row').nth(2);
      await expect(apo).toContainText('Apotheken-Notdienst');
      await expect(apo.locator('.ct-row-num')).toHaveCount(0); // Notfall-Nummern nur in den Details
      await expect(apo.locator('.ct-tile')).toHaveCount(0); // ohne Emoji
      await apo.click();
      await expect(page.locator('.ct-pane')).toContainText('22833 (max. 69 ct/Min.)');
      await expect(page.locator('.ct-pane a[href="https://www.aponet.de/notdienstsuche"]')).toHaveCount(1);
      // Notfall: Polizei oben, Nummer direkt in der Liste, ohne Pfeil (keine Details)
      const sos = page.locator('.ct-group.emergency .ct-row');
      await expect(sos.first()).toContainText('Polizei');
      await expect(sos.nth(1)).toContainText('Feuerwehr & Notarzt');
      await expect(sos.first().locator('.ct-tile')).toHaveCount(0); // auch Notfall-Zeilen ohne Symbol – das steht an der Überschrift
      await expect(sos.first().locator('.ct-row-num')).toHaveCount(0);
      // 112 und 110 haben die 5 W-Fragen als Details (Pfeil)
      await expect(sos.first().locator('.ct-chev')).toHaveCount(1);
      await sos.first().click();
      await expect(page.locator('.ct-pane .ct-guide')).toContainText('Wer ist beteiligt?');
      await sos.nth(1).click();
      await expect(page.locator('.ct-pane .ct-guide')).toContainText('Welche Verletzungen oder Beschwerden?');
      await expect(page.locator('.ct-pane .ct-guide li')).toHaveCount(5);
      await expect(page.locator('.ct-pane .ct-guide h3')).toHaveText('Beim Anruf: Die 5 W-Fragen');
      await page.screenshot({ path: 'test-results/nummern-112-ipad.png' });

      await expect(page.getByRole('button', { name: 'Nummer eintragen' })).toHaveCount(0); // kein eigener Knopf mehr oben
      await page.getByRole('button', { name: 'Neu', exact: true }).click();
      await page.getByRole('group', { name: 'Neu anlegen' }).getByRole('button', { name: 'Lokales' }).click();
      const dlg = page.getByRole('dialog', { name: 'Nummer eintragen' });
      await dlg.getByLabel('Name', { exact: true }).fill('Zahnärztin Dr. Muster');
      await dlg.getByLabel('Ausführlicher Name').fill('Zahnarztpraxis Dr. Muster & Partner');
      await dlg.getByLabel('Telefon').fill('030 123 456');
      await dlg.getByLabel('Webseite').fill('praxis-muster.de');
      await dlg.getByRole('button', { name: 'Sprechzeiten Montag: Zeit hinzufügen' }).click(); // 8:00–12:00
      await dlg.getByRole('button', { name: 'Sprechzeiten Montag: Zeit hinzufügen' }).click(); // 14:00–18:00
      await dlg.getByRole('button', { name: 'Montag für Di–Fr übernehmen' }).first().click();
      await dlg.getByLabel('Sprechzeiten Freitag 1. Ende').fill('11:30');
      await dlg.getByRole('button', { name: 'Sprechzeiten Freitag: Zeit entfernen' }).nth(1).click();
      await dlg.getByLabel('Sprechzeiten Freitag: Zusatz').fill('nur Termin');
      await dlg.getByRole('button', { name: 'Telefonsprechstunde' }).click();
      await dlg.getByRole('button', { name: 'Telefonsprechstunde Montag: Zeit hinzufügen' }).click();
      await dlg.getByLabel('Telefonsprechstunde Montag 1. Beginn').fill('12:15');
      await dlg.getByLabel('Telefonsprechstunde Montag 1. Ende').fill('13:00');
      await dlg.getByRole('button', { name: 'Montag für Di–Fr übernehmen' }).nth(1).click();
      await dlg.getByLabel('Adresse (optional)').fill('Musterstraße 1\n12345 Musterstadt');
      await expect(dlg.getByRole('radio', { name: /^Symbol/ })).toHaveCount(0); // kein Emoji-Wähler mehr, Symbol kommt automatisch
      await dlg.getByRole('button', { name: 'Speichern' }).click();
      await expect(dlg).toHaveCount(0);

      // Liste: Status + Pfeil, keine Nummer; Antippen zeigt die Details rechts
      const row = page.locator('.ct-row', { hasText: 'Zahnärztin Dr. Muster' });
      await expect(row.locator('.ct-status')).toHaveText('bis 11:30 · nur Termin');
      await expect(row.locator('.ct-chev')).toHaveCount(1);
      await expect(row).not.toContainText('030 123 456');
      await row.click();
      await expect(row).toHaveAttribute('aria-current', 'true');
      const pane = page.locator('.ct-pane');
      await expect(pane.locator('h2')).toHaveText('Zahnarztpraxis Dr. Muster & Partner'); // ausführlich nur rechts
      await expect(pane.locator('.ct-num')).toHaveText('030 123 456');
      await expect(pane.locator('.ct-side .ct-box').first()).toContainText('Telefon'); // Telefon über der Adresse
      await expect(pane.locator('.ct-side .ct-box').nth(1)).toContainText('Adresse');
      await expect(pane.locator('tr.today th')).toHaveText('Freitag'); // heute nur farbig, ohne Zusatz
      await expect(pane.locator('tr.today td')).toContainText('8:00–11:30');
      await expect(pane.locator('tr.today .ct-day-note')).toHaveText('nur Termin'); // Zusatz direkt hinter der Uhrzeit, gleiche Zeile
      const [timeBox, noteBox] = [
        await pane.locator('tr.today .ct-nw').first().boundingBox(),
        await pane.locator('tr.today .ct-day-note').boundingBox(),
      ];
      expect(Math.abs(timeBox!.y - noteBox!.y), 'Zusatz in derselben Zeile').toBeLessThan(4);
      await expect(pane.locator('tr').first()).toContainText('8:00–12:00 & 14:00–18:00');
      await expect(pane).toContainText('Mo–Fr');
      await expect(pane).toContainText('12:15–13:00');
      await expect(pane).toContainText('12345 Musterstadt');
      await expect(pane.getByRole('link', { name: /praxis-muster\.de/ })).toHaveAttribute('href', 'https://praxis-muster.de/');
      await expect(page.locator('a[href^="tel:"]')).toHaveCount(0); // kein Anruf-Knopf
      await page.screenshot({ path: 'test-results/nummern-ipad.png' });

      // Details: Titel ohne Symbol, Kategorie darunter; Zeilen der Liste ohne eigenes Symbol (steht an der Kategorie)
      await expect(pane.locator('.ct-head .ct-tile')).toHaveCount(0); // Titel der Details ohne Symbol
      await expect(pane.locator('.ct-kind')).toHaveText('Gesundheit');
      await expect(pane.locator('.ct-head h2')).toHaveCSS('font-size', '18px'); // Titel der Details etwas kleiner
      await expect(row.locator('.ct-tile')).toHaveCount(0);
      await expect(page.locator('.ct-group.doctor h2')).toContainText('Gesundheit');
      // ändern über den Stift in den Details
      await pane.getByRole('button', { name: 'Ändern' }).click();
      const edit = page.getByRole('dialog', { name: 'Nummer ändern' });
      await expect(edit.getByLabel('Sprechzeiten Freitag: Zusatz')).toHaveValue('nur Termin');
      await expect(edit.getByRole('radio', { name: /Gesundheit/ })).toHaveAttribute('aria-checked', 'true');
      await edit.getByLabel('Sprechzeiten Freitag: Zusatz').fill('ausschließlich Terminsprechstunde');
      await edit.getByRole('button', { name: 'Speichern' }).click();
      await expect(edit).toHaveCount(0);
      // langer Zusatz: passt er nicht neben die Uhrzeit, steht er als Ganzes darunter (nicht mitten im Text umbrochen)
      const longNote = pane.locator('tr.today .ct-day-note');
      await expect(longNote).toHaveText('ausschließlich Terminsprechstunde');
      const [t2, n2] = [await pane.locator('tr.today .ct-nw').first().boundingBox(), await longNote.boundingBox()];
      expect(n2!.height, 'Zusatz in einer Zeile').toBeLessThan(t2!.height * 1.5);
      expect(Math.abs(n2!.y - t2!.y) < 4 || n2!.y >= t2!.y + t2!.height - 2, 'daneben oder ganz darunter').toBe(true);
      await page.screenshot({ path: 'test-results/nummern-zusatz.png' });

      // Eintrag ohne Details: Nummer steht in der Liste (Vorwahl abgesetzt), Antippen öffnet direkt das Formular
      const bueroId = ((await adminApi('/contacts', { kind: 'office', name: 'Bürgerbüro', phone: '03322000009' })) as { id: string }).id;
      const buero = page.locator('.ct-row', { hasText: 'Bürgerbüro' });
      await expect(buero.locator('.ct-row-num')).toHaveText('03322 000009');
      await expect(buero.locator('.ct-chev')).toHaveCount(0);
      await expect(buero.locator('.ct-chev-gap')).toHaveCount(1); // Platz in Pfeilbreite: Nummern bündig
      await buero.click();
      await expect(page.getByRole('dialog', { name: 'Nummer ändern' }).getByLabel('Name', { exact: true })).toHaveValue('Bürgerbüro');
      await page.keyboard.press('Escape');
      await adminApi(`/contacts/${bueroId}`, undefined, 'DELETE'); // spätere Tests zählen die Ämter
      // Notfall ohne weitere Angaben: keine Nummer in der Liste, aber Pfeil – die Nummer steht in den Details
      await adminApi('/contacts', { kind: 'emergency', name: 'Giftnotruf', phone: '03019240' });
      const gift = page.locator('.ct-row', { hasText: 'Giftnotruf' });
      await expect(gift.locator('.ct-row-num')).toHaveCount(0);
      await expect(gift.locator('.ct-chev')).toHaveCount(1);
      await gift.click();
      await expect(page.locator('.ct-pane .ct-num')).toHaveText('030 19240');
      await row.click();

      // löschen im Formular, ohne Rückfrage – mit Rückgängig (alles kommt wieder, auch die Zeiten)
      await pane.getByRole('button', { name: 'Ändern' }).click();
      await page.getByRole('dialog', { name: 'Nummer ändern' }).getByRole('button', { name: 'Löschen' }).click();
      await expect(row).toHaveCount(0);
      await page.getByRole('button', { name: 'Rückgängig' }).click();
      await expect(row.locator('.ct-status')).toHaveText('bis 11:30 · nur Termin');
      await expect(row.locator('.ct-chev')).toHaveCount(1);
    });

    test('schmaleres iPad (1024 px): nichts lässt sich seitlich schieben, Kontaktkästen unter den Sprechzeiten', async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 11, 9, 12));
      await adminApi('/contacts', { kind: 'doctor', name: 'Kinderarztpraxis (Dr. Mustermann-Beispiel)', phone: '03322274200' });
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.goto('/#/contacts');
      await page.locator('.ct-row', { hasText: 'Zahnärztin' }).click();
      const pane = page.locator('.ct-pane');
      await expect(pane.locator('tr.today')).toBeVisible();
      const wide = await page.locator('.contacts').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(wide, 'kein seitliches Schieben').toBeLessThanOrEqual(0);
      const hours = (await pane.locator('.ct-hours').boundingBox())!;
      const tel = (await pane.locator('.ct-side .ct-box').first().boundingBox())!;
      expect(tel.y, 'Telefon/Adresse/Webseite unter den Sprechzeiten').toBeGreaterThan(hours.y + hours.height - 1);
      await page.screenshot({ path: 'test-results/nummern-ipad-1024.png' });
    });

    test('Liste: kurzer Name und „geschlossen“ / „bis … offen“ in einer Zeile (iPad, Browser)', async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 11, 9, 12)); // Freitag
      const day = {
        slots: [
          ['08:00', '12:00'],
          ['14:00', '18:00'],
        ],
        note: '',
      };
      const off = { slots: [], note: '' };
      const fri = { slots: [['08:00', '11:30']], note: '' };
      await adminApi('/contacts', {
        kind: 'doctor',
        name: 'Hausarztpraxis',
        phone: '03322000000',
        openHours: [day, day, day, day, off, off, off],
      });
      await adminApi('/contacts', {
        kind: 'doctor',
        name: 'Kinderarzt',
        phone: '03322000001',
        openHours: [day, day, day, day, fri, off, off],
      });
      await page.goto('/#/contacts');
      for (const vp of [{ width: 1024, height: 768 }, IPAD, { width: 1440, height: 900 }]) {
        await page.setViewportSize(vp);
        for (const [name, text] of [
          ['Hausarztpraxis', 'geschlossen'],
          ['Kinderarzt', 'bis 11:30 offen'],
        ] as const) {
          const row = page.locator('.ct-row', { has: page.locator('b', { hasText: new RegExp(`^${name}$`) }) });
          await expect(row.locator('.ct-status')).toHaveText(text);
          const b = (await row.locator('.ct-main b').boundingBox())!;
          const st = (await row.locator('.ct-status').boundingBox())!;
          expect(Math.abs(st.y + st.height / 2 - (b.y + b.height / 2)), `${name} bei ${vp.width} px: Status neben dem Namen`).toBeLessThan(
            8,
          );
        }
      }
      // heute grün hinterlegt
      await page.locator('.ct-row', { has: page.locator('b', { hasText: /^Kinderarzt$/ }) }).click();
      await expect(page.locator('.ct-pane tr.today th')).toHaveText('Freitag');
      await page.screenshot({ path: 'test-results/nummern-browser-1440.png' });
      await page.setViewportSize(IPAD);
      await page.screenshot({ path: 'test-results/nummern-ipad-1180.png' });
      // heute geschlossen: neutral statt grün (grün heißt überall „offen“)
      await page.locator('.ct-row', { has: page.locator('b', { hasText: /^Hausarztpraxis$/ }) }).click();
      const shut = page.locator('.ct-pane tr.today.shut');
      await expect(shut).toContainText('geschlossen');
      await expect(shut.locator('td')).not.toHaveCSS('background-color', /rgba?\(40, 122, 79/);
      await page.screenshot({ path: 'test-results/nummern-heute-zu-ipad.png' });
    });

    test('Wochenende: alle Praxen „geschlossen“ (auch mit Sa-Zeiten), Sa/So nicht in den Details, Bereitschaftsdienst ohne Stand', async ({
      page,
    }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 12, 10, 0)); // Samstag 10:00
      const day = { slots: [['08:00', '12:00']], note: '' };
      const off = { slots: [], note: '' };
      await adminApi('/contacts', {
        kind: 'doctor',
        name: 'Samstagspraxis',
        phone: '03322000002',
        openHours: [day, day, day, day, day, day, off],
        address: 'Musterstraße 2',
      });
      await adminApi('/contacts', { kind: 'doctor', name: 'Bereitschaft Muster', phone: '03322000003', hours: 'rund um die Uhr' });
      await page.setViewportSize(IPAD);
      await page.goto('/#/contacts');
      const row = (name: string) => page.locator('.ct-row', { has: page.locator('b', { hasText: new RegExp(`^${name}$`) }) });
      await expect(row('Samstagspraxis').locator('.ct-status')).toHaveText('geschlossen');
      await expect(row('Kinderarzt').locator('.ct-status')).toHaveText('geschlossen');
      await expect(row('Bereitschaft Muster').locator('.ct-status')).toHaveCount(0);
      await expect(page.locator('.ct-group.emergency .ct-status')).toHaveCount(0);
      await row('Samstagspraxis').click();
      const pane = page.locator('.ct-pane');
      await expect(pane.locator('tbody th')).toHaveText(['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag']);
      await expect(pane.locator('tr.today')).toHaveCount(0);
      await page.screenshot({ path: 'test-results/nummern-wochenende-ipad.png' });
    });

    test('iPhone: Liste volle Breite, Details im Fenster', async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 11, 9, 12));
      await page.setViewportSize(IPHONE);
      await page.goto('/#/contacts');
      const row = page.locator('.ct-row', { hasText: 'Zahnärztin' });
      await expect(row.locator('.ct-status')).toHaveText('bis 11:30 · nur Termin');
      await expect(page.locator('.ct-pane')).toHaveCount(0);
      const vp = page.viewportSize()!;
      for (const el of [row, page.locator('.ct-group.emergency')]) {
        const b = (await el.boundingBox())!;
        expect(b.x + b.width, 'nichts ragt über den Rand').toBeLessThanOrEqual(vp.width);
      }
      await page.screenshot({ path: 'test-results/nummern-iphone.png' });
      // Schnellfilter „Jetzt offen“: nur, was gerade offen hat (Freitag 9:12: Zahnärztin ja, Hausarztpraxis Fr zu); Notfall bleibt
      const openChip = page.getByRole('group', { name: 'Kategorien' }).getByRole('button', { name: /Jetzt offen/ });
      await openChip.click();
      await expect(openChip).toHaveAttribute('aria-pressed', 'true');
      // als Schalter, nicht als zweiter Reiter: Haken statt Punkt, grüner Rand, nicht voll gefüllt wie „Alle“
      await expect(openChip.locator('svg.lucide-check')).toHaveCount(1);
      await expect(openChip.locator('.ct-dot')).toHaveCount(0);
      const [chipBg, allBg] = await Promise.all([
        openChip.evaluate((el) => getComputedStyle(el).backgroundColor),
        page
          .getByRole('group', { name: 'Kategorien' })
          .getByRole('button', { name: /^Alle/ })
          .evaluate((el) => getComputedStyle(el).backgroundColor),
      ]);
      expect(chipBg, 'nur leicht getönt').not.toBe(allBg);
      expect(await openChip.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset');
      await expect(row).toBeVisible();
      await expect(page.locator('.ct-list .ct-row', { hasText: 'Hausarztpraxis' })).toHaveCount(0);
      await expect(page.locator('.ct-group.emergency .ct-row', { hasText: 'Polizei' })).toBeVisible(); // Notrufe bleiben bei „Jetzt offen“
      // die Zahl am Filter zählt, was offen hat: Notrufe stehen weiter da, zählen aber nicht mit
      await expect(openChip.locator('.ct-count')).toHaveText(String(await page.locator('.ct-group:not(.emergency) .ct-row').count()));
      // auch die Reiter zählen mit dem Filter („Alle“ = so viele Zeilen wie die Liste)
      await expect(page.getByRole('group', { name: 'Kategorien' }).getByRole('button', { name: /^Alle/ }).locator('.ct-count')).toHaveText(
        String(await page.locator('.ct-list .ct-row').count()),
      );
      await page.screenshot({ path: 'test-results/nummern-jetzt-offen-iphone.png' });
      await openChip.click();
      await expect(page.locator('.ct-list .ct-row', { hasText: 'Hausarztpraxis' })).toHaveCount(1);
      await row.click();
      const sheet = page.getByRole('dialog', { name: 'Zahnarztpraxis Dr. Muster & Partner' });
      await expect(sheet.locator('tr.today')).toContainText('8:00–11:30');
      await page.screenshot({ path: 'test-results/nummern-details-iphone.png' });
      await sheet.getByRole('button', { name: 'Ändern' }).click();
      await expect(page.getByRole('dialog', { name: 'Nummer ändern' })).toBeVisible();
      await page.screenshot({ path: 'test-results/nummern-formular-iphone.png', fullPage: true });
      await page.keyboard.press('Escape');
    });
    test('iPhone: Fenster bleibt im Bildschirm bei zwei Zeiten und langem Zusatz', async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 11, 9, 12)); // Freitag
      const day = {
        slots: [
          ['08:00', '12:00'],
          ['14:00', '18:00'],
        ],
        note: '',
      };
      const fri = { slots: [['08:00', '11:30']], note: 'Ausschließlich Terminsprechstunde' };
      const off = { slots: [], note: '' };
      const call = { slots: [['12:15', '13:00']], note: '' };
      await adminApi('/contacts', {
        kind: 'doctor',
        name: 'Hausarzt Muster',
        fullName: 'Hausarztpraxis Dr. med. Max Mustermann & Erika Mustermann',
        phone: '033220000000',
        openHours: [day, day, day, day, fri, off, off],
        phoneHours: [call, call, call, call, call, off, off],
        address: 'Musterstraße 1a\n12345 Musterstadt',
        website: 'praxis-muster.de',
      });
      await page.setViewportSize(IPHONE);
      await page.goto('/#/contacts');
      await page.locator('.ct-row', { hasText: 'Hausarzt Muster' }).click();
      const sheet = page.getByRole('dialog', { name: /Erika Mustermann/ });
      const today = sheet.locator('tr.today td');
      await expect(today).toContainText('Ausschließlich Terminsprechstunde');
      await expect(today, 'Zusatz in eigener Zeile statt mit „·“').not.toContainText('·');
      // Tage kurz (Mo, Di …), vorgelesen der ganze Name; zwei Zeiträume passen in eine Zeile
      const mon = sheet.locator('.ct-hours tbody tr').first();
      await expect(mon.locator('th .ct-day-long')).toBeHidden();
      expect(await mon.locator('th').evaluate((el) => getComputedStyle(el, '::before').content)).toBe('"Mo"');
      await expect(mon.locator('th')).toHaveAttribute('aria-label', 'Montag');
      const line = (await mon.locator('td .ct-nw').first().boundingBox())!;
      expect((await mon.locator('td').boundingBox())!.height, '8:00–12:00 & 14:00–18:00 in einer Zeile').toBeLessThan(line.height * 1.6);
      await expect(sheet.locator('.ct-num')).toHaveText('03322 0000000'); // Vorwahl abgesetzt
      const vp = page.viewportSize()!;
      for (const el of [sheet, sheet.getByRole('button', { name: 'Schließen' }), sheet.locator('.ct-hours')]) {
        const b = (await el.boundingBox())!;
        expect(b.x, 'nichts ragt links heraus').toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, 'nichts ragt rechts heraus').toBeLessThanOrEqual(vp.width);
      }
      expect(
        (await sheet.getByRole('button', { name: 'Schließen' }).boundingBox())!.width,
        'Schließen-Knopf bleibt 44 px breit (Toleranz fürs Einblenden)',
      ).toBeGreaterThan(43);
      await page.screenshot({ path: 'test-results/nummern-iphone-lang.png' });
    });

    test('viele Kategorien: Notfall als Reiter „Im Notfall“, Reiter mit Anzahl, Suche, Kategorie im Formular', async ({ page }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 11, 9, 12));
      for (const [kind, name] of [
        ['club', 'Trainer Fußball'],
        ['club', 'Musikschule'],
        ['office', 'Bürgeramt'],
        ['office', 'Familienkasse'],
        ['home', 'Schlüsseldienst'],
        ['school', 'Grundschule Muster'],
        ['other', 'Babysitterin'],
        ['doctor', 'Kinderärztin Vertretung'],
      ] as const) {
        await adminApi('/contacts', { kind, name, phone: '030 555 000' });
      }
      await page.setViewportSize(IPAD);
      await page.goto('/#/contacts');
      const cats = page.getByRole('group', { name: 'Kategorien' });
      await expect(cats.getByRole('button', { name: /^Alle/ })).toHaveAttribute('aria-pressed', 'true');
      await expect(cats.getByRole('button', { name: /Ämter 2/ })).toBeVisible();
      await expect(page.locator('.ct-group.office h2 .ct-tile svg')).toHaveClass(/lucide-landmark/);
      // Abschnitt als getönter Kasten in seiner Farbe; Überschrift ohne Anzahl (steht im Reiter), Symbol ohne Kachel; Auswahl grau, nicht in der Farbe
      const office = page.locator('.ct-group.office');
      await expect(office.locator('h2')).toHaveText('Ämter & Behörden');
      await expect(office.locator('h2 .ct-tile')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      const tint = await office.evaluate((el) => getComputedStyle(el).backgroundColor);
      const doctorTint = await page.locator('.ct-group.doctor').evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(tint, 'Abschnitte je Kategorie unterschiedlich getönt').not.toBe(doctorTint);
      // Titel der Details steht so weit oben im Kasten wie die Überschrift im Abschnitt (ohne Suche darüber also auf einer Höhe)
      await page.locator('.ct-list .ct-row:has(.ct-chev)').first().click();
      const top = async (sel: string) => (await page.locator(sel).first().boundingBox())!.y;
      const inHead = (await top('.ct-group h2')) - (await top('.ct-group'));
      const inPane = (await top('.ct-pane h2')) - (await top('.ct-pane'));
      expect(Math.abs(inHead - inPane), 'Details-Titel auf Höhe der Überschrift').toBeLessThanOrEqual(6);
      // frühere Kategorien Verein und Haus (ältere App) landen unter „Weitere“; keine eigenen Reiter mehr
      await expect(cats.getByRole('button')).toHaveCount(7);
      await expect(cats.getByRole('button', { name: /Weitere 4/ })).toBeVisible();
      await expect(cats.getByRole('button', { name: /Verein|Haus/ })).toHaveCount(0);
      await page.screenshot({ path: 'test-results/nummern-kategorien-ipad.png' });
      await cats.getByRole('button', { name: /Ämter/ }).click();
      await expect(page.locator('.ct-list .ct-row')).toHaveCount(2);
      await expect(page.locator('.ct-row', { hasText: 'Polizei' })).toHaveCount(0); // Notfall ist ein eigener Reiter
      // Rechts nur, was zum Reiter passt: Einträge ohne Details ⇒ Hinweis; unter „Im Notfall“ die 5 W, Reiter gewechselt ⇒ weg
      await expect(page.locator('.ct-pane .ct-guide')).toHaveCount(0);
      await expect(page.locator('.ct-pane')).toContainText('zeigen hier ihre Details');
      await cats.getByRole('button', { name: /Im Notfall/ }).click();
      await page.locator('.ct-row', { hasText: 'Polizei' }).click();
      await expect(page.locator('.ct-pane .ct-guide')).toBeVisible();
      await cats.getByRole('button', { name: /Weitere/ }).click();
      await expect(page.locator('.ct-pane .ct-guide')).toHaveCount(0);
      await cats.getByRole('button', { name: /Ämter/ }).click();
      await cats.getByRole('button', { name: /^Alle/ }).click();
      const search = page.getByRole('searchbox', { name: 'Lokales durchsuchen' });
      await search.fill('musik');
      await expect(page.locator('.ct-list .ct-row')).toHaveCount(1);
      await expect(page.locator('.ct-list .ct-row')).toContainText('Musikschule');
      await search.fill('gibtsnicht');
      await expect(page.getByText('Nichts gefunden für „gibtsnicht“.')).toBeVisible();
      await page.getByRole('button', { name: 'Suche leeren' }).click();
      await expect(page.locator('.ct-row', { hasText: 'Babysitterin' })).toBeVisible();
      // Kategorie im Formular: alle fünf wählbar, Wechsel verschiebt den Eintrag
      await page.locator('.ct-row', { hasText: 'Familienkasse' }).click();
      const dlg = page.getByRole('dialog', { name: 'Nummer ändern' });
      await expect(dlg.getByRole('radiogroup', { name: 'Kategorie' }).getByRole('radio')).toHaveCount(5);
      await expect(dlg.getByRole('radio', { name: /Ämter & Behörden/ })).toHaveAttribute('aria-checked', 'true');
      await dlg.getByRole('radio', { name: /Weitere/ }).click();
      await dlg.getByRole('button', { name: 'Speichern' }).click();
      await expect(cats.getByRole('button', { name: /Ämter 1/ })).toBeVisible();
      const vp = page.viewportSize()!;
      expect(await page.evaluate(() => document.querySelector('.contacts')!.scrollWidth), 'nichts seitlich').toBeLessThanOrEqual(vp.width);
      await page.setViewportSize(IPHONE);
      await expect(cats).toBeVisible();
      for (const el of [cats, search]) {
        const b = (await el.boundingBox())!;
        expect(b.x + b.width, 'iPhone: nichts ragt über den Rand').toBeLessThanOrEqual(IPHONE.width);
      }
      expect(
        await page.evaluate(() => document.querySelector('.contacts')!.scrollWidth),
        'iPhone: nichts seitlich (Reiter wischen nur in sich)',
      ).toBeLessThanOrEqual(IPHONE.width);
      await page.evaluate(() => document.querySelector('.contacts')!.scrollTo(0, 0));
      await page.screenshot({ path: 'test-results/nummern-kategorien-iphone.png' });
      // Dunkel: Kategorie-Symbole bleiben erkennbar (hellere Tinte auf getönter Kachel)
      await forceTheme(page, 'dark'); // Design gilt für alle Geräte – nur hier im Test umgestellt
      await page.setViewportSize(IPAD);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.locator('.ct-group.doctor h2 .ct-tile')).toBeVisible();
      await page.screenshot({ path: 'test-results/nummern-kategorien-ipad-dunkel.png' });
    });
  });

  test.describe('Wand-iPad', () => {
    test.use({ storageState: auth('wall') });
    test('Kinder sehen alles samt Details, können aber nichts ändern', async ({ page }) => {
      await page.setViewportSize(IPAD);
      await page.goto('/#/contacts');
      await expect(page.locator('.ct-pane .ct-guide')).toHaveCount(0); // rechts zuerst der erste Eintrag der Liste, nicht der Notruf
      await page.locator('.ct-row', { hasText: 'Polizei' }).click();
      await expect(page.locator('.ct-pane .ct-guide')).toContainText('Wer ist beteiligt?'); // Notruf ⇒ die 5 W
      await page.locator('.ct-row', { hasText: 'Zahnärztin' }).click();
      await expect(page.locator('.ct-pane .ct-num')).toHaveText('030 123 456');
      await expect(page.getByRole('button', { name: 'Neu', exact: true })).toHaveCount(0); // ohne Eltern-PIN kein „Neu“
      await expect(page.getByRole('button', { name: 'Ändern' })).toHaveCount(0);
      await expect(page.locator('div.ct-row', { hasText: 'Kinderarztpraxis' })).toHaveCount(1); // ohne Details nicht antippbar
      await page.locator('.ct-row', { hasText: 'Giftnotruf' }).click(); // Notfall: Nummer steht in den Details
      await expect(page.locator('.ct-pane .ct-num')).toHaveText('030 19240');
    });
  });
});
