// Wand-Display (Kinder): abhaken ja, löschen und bearbeiten nein; „Mein Tag“ direkt aus der Leiste.
import { test, expect, auth, adminApi, IPAD, IPHONE, freshData, swipeLeft, chooseView, midweek } from './helpers.ts';
import { now } from './clock.ts';

/** Tag in Ortszeit wie im Browser (Europe/Berlin) – in UTC wäre es kurz nach Mitternacht noch der Vortag */
const localDay = (n: number) => {
  const d = now();
  d.setDate(d.getDate() + n); // Kalendertage, nicht 24 Stunden (Tag der Zeitumstellung)
  return d.toLocaleDateString('sv-SE');
};

freshData();

test.describe('Wand-Display (Kinder)', () => {
  test.use({ storageState: auth('wall') });

  test('Abendmodus „Auto“: am Wand-iPad abends warm gedimmt, mittags nicht', async ({ page }) => {
    const evening = now();
    evening.setHours(19, 30, 0, 0);
    await page.clock.install({ time: evening });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar'); // keine Geräte-Einstellung gesetzt ⇒ „Auto“
    await expect(page.locator('.main')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('pk.prefs'))).toBeNull();
    await expect(page.getByTestId('evening')).toHaveCount(1); // Auto + Wand-Login
    await page.clock.setSystemTime(new Date(now().setHours(12, 0, 0, 0)));
    await page.reload();
    await expect(page.locator('.main')).toBeVisible();
    await expect(page.getByTestId('evening')).toHaveCount(0);
  });

  test('„Woche ab heute“: die Woche beginnt heute, „Weiter“ springt sieben Tage', { tag: '@safari' }, async ({ page }) => {
    const wed = midweek(); // nicht Montag – sonst sähe Mo–So genauso aus
    await page.clock.install({ time: wed });
    await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ weekFrom: 'today' })));
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await chooseView(page, 'Woche');
    const day = (n: number) =>
      new Date(+wed + n * 86400_000).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', timeZone: 'Europe/Berlin' });
    const range = page.locator('.period-fit > span').first();
    await expect(range).toContainText(`${day(0)} – ${day(6)}`);
    await expect(page.getByRole('button', { name: 'Heute' })).not.toHaveClass(/\bhl\b/);
    await page.getByRole('button', { name: 'Weiter' }).click();
    await expect(range).toContainText(`${day(7)} – ${day(13)}`);
  });

  test('Kalender lässt sich nicht herunterziehen (kein Gummiband)', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.tg-body, .month, .dn-col').first()).toBeVisible();
    const modes = await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('.tg-body, .dn-col, .scroll')].map(
        (el) => getComputedStyle(el).overscrollBehaviorY,
      ),
    );
    expect(modes.length).toBeGreaterThan(1);
    for (const m of modes) expect(m).toBe('none');
  });

  test('Aufgaben abhaken ja, löschen nein', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/chores');
    const check = page.getByRole('button', { name: /“ erledigt$/ }).first();
    await check.click();
    await expect(page.getByRole('button', { name: /“ erledigt$/, pressed: true }).first()).toBeVisible();
    // Wischen löscht am Wand-iPad nichts
    const row = page.locator('.item').first();
    const title = await row.innerText();
    await swipeLeft(page, row);
    await expect(page.locator('.item-del')).toHaveCount(0);
    await expect(page.locator('.item', { hasText: title.split('\n')[0]! })).toHaveCount(1);
  });

  test('sieht den Stundenplan, kann ihn aber nicht bearbeiten', async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await page.locator('.nav-btn', { hasText: 'Schule' }).click();
    await expect(page.locator('.tt-line', { hasText: 'Mathe' }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bearbeiten' })).toHaveCount(0);
  });

  test('„Mein Tag“ aus der Leiste: Kind wählen; Aufgabe für alle gibt dem Kind einen Stern; selbst angelegt erst ab morgen', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const open = page.locator('nav').getByRole('button', { name: 'Mein Tag' });
    await open.click();
    await expect(open).toHaveAttribute('aria-expanded', 'true'); // Menü offen – für VoiceOver angesagt
    await page.getByRole('group', { name: 'Wer bist du?' }).getByRole('button').first().click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await expect(day).toBeVisible();
    const stars = async () => Number((await day.locator('.kid-stars').textContent())!.match(/\d+/)![0]);
    await page.waitForLoadState('networkidle'); // Sternzahl geladen (vorher kurz 0)
    const before = await stars();
    const fam = day.locator('.kid-card', { has: page.locator('.for-all') }).first();
    await expect(fam.locator('.for-all')).toHaveText('für alle'); // Schild mit Text, nicht nur Symbol
    const order = () => day.locator('.kid-card .label').allTextContents();
    const was = await order();
    await fam.click();
    await expect(day.locator('.kid-stars')).toContainText(String(before + 1));
    expect(await order()).toEqual(was); // abgehakt bleibt an seinem Platz (kein Springen unter dem Finger)
    await page.waitForTimeout(600); // bewusst wieder aufhaken (nicht als Doppel-Tipp)
    await fam.click(); // zurück
    await expect(day.locator('.kid-stars')).toContainText(String(before));
    // selbst dazugenommen (Kinder dürfen anlegen): Hinweis „ab morgen“, abhaken gibt heute keinen Stern
    await adminApi('/settings', { wall: { kidsCreate: true } }, 'PUT');
    await day.getByRole('button', { name: 'Aufgabe dazunehmen' }).click();
    await page.getByRole('button', { name: 'Lesen hinzufügen' }).click();
    await page.keyboard.press('Escape');
    const mine = day.locator('.kid-card', { hasText: 'Lesen' });
    await expect(mine).toContainText('ab morgen');
    await mine.click();
    await expect(mine).toHaveClass(/done/);
    await expect(day.locator('.kid-stars')).toContainText(String(before));
  });

  test('„Mein Tag“: Stern fliegt zur Zahl, letzte Aufgabe ⇒ Kompass aus den Bildern des Tages, Stufe öffnet die Expeditionskarte', async ({
    page,
  }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
    await page.getByRole('group', { name: 'Wer bist du?' }).getByRole('button').first().click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await page.waitForLoadState('networkidle');
    // Stufe antippen ⇒ alle Stationen, genau eine „Du bist hier“, Schließen führt zurück
    await day.getByRole('button', { name: /Expeditionskarte öffnen/ }).click();
    const map = page.getByRole('dialog', { name: 'Meine Expedition' });
    await expect(map.locator('.rank-map li')).toHaveCount(12);
    await expect(map.locator('.rank-map .here')).toHaveCount(1);
    await expect(map.getByRole('button', { name: /Astronaut\. Dafür brauchst du/ })).toBeVisible();
    await map.getByRole('button', { name: 'Schließen' }).click();
    await expect(map).toHaveCount(0);
    // Fokus zurück auf der Stufe: nur ihr eigener Rand in Personenfarbe, kein zweiter dunkler Rahmen
    const rank = day.locator('.kid-rank');
    await expect(rank).toBeFocused();
    expect(await rank.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none');
    // alles offene abhaken: jeder Stern fliegt, die letzte Karte baut den Kompass
    const open = day.locator('.kid-card:not(.done)');
    const n = await open.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      await open.first().click();
      if (i === 0) await expect(page.locator('.kid-fly')).toHaveCount(1);
      if (i < n - 1) await expect(page.locator('.kid-cheer')).toHaveCount(0);
      await page.waitForTimeout(550); // kein Doppel-Tipp
    }
    const cheer = page.locator('.kid-cheer');
    await expect(cheer).toHaveCount(1);
    expect(await cheer.locator('.cheer-pic').allTextContents()).toEqual(await day.locator('.kid-card .pic').allTextContents());
    await expect(day.locator('.sub')).toContainText('Alles geschafft');
    await expect(cheer).toHaveCount(0, { timeout: 5000 }); // verschwindet von selbst
    // noch einmal: Antippen beendet die Feier sofort und hakt darunter nichts auf
    const last = day.locator('.kid-card').last();
    await last.click();
    await expect(last).not.toHaveClass(/done/);
    await page.waitForTimeout(550);
    await last.click();
    await expect(cheer).toHaveCount(1);
    await page.waitForTimeout(550);
    const box = (await last.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(cheer).toHaveCount(0, { timeout: 1000 });
    await expect(last).toHaveClass(/done/);
    // „Bewegung reduzieren“: dasselbe Bild, nur ein- und ausgeblendet
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(550);
    await last.click();
    await expect(last).not.toHaveClass(/done/);
    await page.waitForTimeout(550);
    await last.click();
    await expect(cheer.locator('.cheer-pic')).toHaveCount(await day.locator('.kid-card').count());
    const names = await cheer.evaluate((e) => e.getAnimations({ subtree: true }).map((a) => (a as CSSAnimation).animationName));
    expect(names.filter((n) => !['cheer-in', 'cheer-out'].includes(n))).toEqual([]);
    await cheer.click();
    await expect(cheer).toHaveCount(0, { timeout: 1000 });
    await page.waitForTimeout(550); // kein Doppel-Tipp beim Aufräumen
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // aufräumen: die eben abgehakten wieder öffnen (folgende Tests brauchen offene Karten)
    for (let i = 0; i < n; i++) {
      await day.locator('.kid-card.done').last().click();
      await page.waitForTimeout(550);
    }
    await expect(day.locator('.kid-card:not(.done)')).toHaveCount(n);
  });

  test('Termine lassen sich am Wand-iPad nicht versehentlich ziehen (öffnen geht)', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.blk').first()).toBeVisible();
    await expect(page.locator('.blk.can-drag')).toHaveCount(0);
  });

  test('„an Schultagen“: Mo in „Mein Tag“, nicht am Feiertag und nicht am Wochenende', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const members = (await adminApi('/members', undefined, 'GET')) as { id: string; name: string }[];
    await adminApi('/todos', { title: 'Schulranzen packen', list: 'chores', memberId: members[2]!.id, repeat: 'school' });
    await adminApi('/todos', { title: 'Zähne putzen', list: 'chores', memberId: members[2]!.id, repeat: 'daily' }); // jeden Tag: zeigt „Liste fertig“
    const dayOf = async (iso: string) => {
      await page.clock.setSystemTime(new Date(iso));
      await page.goto('/#/calendar');
      await page.reload();
      await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
      await page.getByRole('group', { name: 'Wer bist du?' }).getByRole('button', { name: members[2]!.name }).click();
      const day = page.getByRole('dialog', { name: /Mein Tag/ });
      // Erst wenn die Liste steht, sagt „nicht da“ etwas. Solange die Feiertage fehlen, gilt jeder Tag als Schultag –
      // die Karte erscheint dann erst und verschwindet mit den Feiertagen, darauf wartet toHaveCount(0)
      await expect(day.locator('.kid-card', { hasText: 'Zähne putzen' })).toBeVisible();
      return day.locator('.kid-card', { hasText: 'Schulranzen packen' });
    };
    await adminApi('/settings', { holidays: { public: true } }, 'PUT'); // in den Testdaten aus (setup.ts)
    try {
      await expect(await dayOf('2026-12-07T12:00:00')).toBeVisible(); // Montag
      await expect(await dayOf('2026-12-25T12:00:00')).toHaveCount(0); // 1. Weihnachtstag (Freitag)
      await expect(await dayOf('2026-12-12T12:00:00')).toHaveCount(0); // Samstag
    } finally {
      await adminApi('/settings', { holidays: { public: false } }, 'PUT'); // gilt sonst für die übrigen Tests der Datei
    }
  });

  test('Belohnungen: Kind löst in „Mein Tag“ ein (Sterne weg), „Rückgängig“ gibt sie zurück; Vorlesen', async ({ page }) => {
    await adminApi('/settings', { todos: { rewards: true } }, 'PUT');
    await adminApi('/rewards', { title: 'Eis essen', icon: '🍦', cost: 1 });
    await adminApi('/rewards', { title: 'Ausflug', icon: '🎡', cost: 500 });
    await page.addInitScript(() => {
      (window as unknown as { spoken: string[] }).spoken = [];
      speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
        (window as unknown as { spoken: string[] }).spoken.push(u.text);
      };
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
    await page.getByRole('group', { name: 'Wer bist du?' }).getByRole('button').first().click();
    const day = page.getByRole('dialog', { name: /Mein Tag/ });
    await day.getByRole('button', { name: 'Vorlesen' }).click();
    expect(await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken[0])).toMatch(
      /^Hallo .+! Noch (eine Aufgabe|[a-zäöüß]+ Aufgaben)[^\d]*$/,
    ); // Zahlen als Wörter (sonst „Homograph“)
    // Doppel-Tipp auf eine Karte (Kinderhände): bleibt abgehakt, der Stern bleibt
    const card = day.locator('.kid-card:not(.done)', { hasNot: page.locator('.for-all') }).first();
    const title = (await card.locator('.label').textContent())!;
    await card.dblclick();
    const ticked = day.locator('.kid-card', { hasText: title }).first();
    await page.waitForTimeout(600);
    await expect(ticked).toHaveAttribute('aria-pressed', 'true');
    // zweiter Stern, falls noch eine Karte offen ist (im Gesamtlauf haben frühere Tests schon Sterne gesammelt)
    const second = day.locator('.kid-card:not(.done)', { hasNot: page.locator('.for-all') });
    if (await second.count()) await second.first().click();
    await expect(day.locator('.kid-stars')).toHaveText(/⭐ [1-9]/);
    await day.getByRole('button', { name: 'Belohnungen' }).click(); // eine Sternzahl oben, keine zweite am Knopf
    const balance = page.locator('.reward-balance');
    await expect(balance).toHaveText(/⭐ [1-9]/);
    const have = Number((await balance.textContent())!.replace(/\D/g, ''));
    // oben dieselbe Zahl wie im Laden (nicht alle je gesammelten Sterne)
    await expect(day.locator('.kid-stars > span[aria-hidden]')).toHaveText(`⭐ ${have}`);
    await expect(day.locator('.kid-stars small')).toHaveText('zum Einlösen');
    // noch zu teuer: Antippen sagt (vorgelesen), wie viele Sterne fehlen – ohne einzulösen
    const tooMuch = page.getByRole('button', { name: /Ausflug, 500 Sterne, noch \d+ Sterne/ });
    await expect(tooMuch).toHaveAttribute('aria-disabled', 'true');
    await tooMuch.click({ force: true }); // aria-disabled: Playwright würde sonst ewig warten – echte Tipps kommen an
    expect(await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.at(-1))).toMatch(
      /^Für Ausflug brauchst du noch [a-zäöüß]+ Sterne\.$/,
    );
    expect(have, 'Testdaten: genug Sterne für zweimal Eis').toBeGreaterThanOrEqual(2);
    await page.getByRole('button', { name: /Eis essen, 1 Sterne/ }).dblclick(); // Doppel-Tipp ⇒ nur einmal eingelöst
    await expect(page.getByText('Eis essen eingelöst')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken.at(-1))).toBe(
      'Eis essen eingelöst. Sag den Eltern Bescheid!',
    );
    await page.waitForTimeout(600);
    await expect(balance).toHaveText(`⭐ ${have - 1}`);
    await expect(day.locator('.kid-stars > span[aria-hidden]')).toHaveText(`⭐ ${have - 1}`);
    await expect(page.locator('.reward-pending .note')).toHaveCount(1);
    await expect(page.locator('.reward-pending')).toContainText('wartet auf die Eltern');
    await page.screenshot({ path: 'test-results/belohnungen-ipad.png' });
    await page.getByRole('button', { name: 'Rückgängig' }).click(); // Hinweis liegt über „Mein Tag“
    await expect(balance).toHaveText(`⭐ ${have}`);
  });

  test('Eltern-PIN: Termin löschen nur mit PIN (falsch ⇒ Hinweis, richtig ⇒ gelöscht); Eltern-Modus sichtbar, „Sperren“', async ({
    page,
  }) => {
    await adminApi('/pin', { pin: '4711' }, 'PUT');
    await adminApi('/events', { title: 'Zahnarzt Wand', start: localDay(0), end: localDay(1), allDay: true, memberIds: ['m-3'] });
    const list = await adminApi(`/events?from=${localDay(0)}T00:00:00.000Z&to=${localDay(1)}T00:00:00.000Z`, undefined, 'GET');
    const e = (list as { id: string; title: string; end: string }[]).find((x) => x.title === 'Zahnarzt Wand')!;
    await adminApi('/events/rides', { id: e.id, to: 'm-2', end: e.end }, 'PUT');
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.getByRole('button', { name: 'Eltern-Modus (PIN)' })).toBeVisible();
    await page.getByText('Zahnarzt Wand').first().click();
    // gesperrt nur nachlesen: kein Formular, „Bearbeiten“ fragt die PIN, bevor jemand etwas eintippt
    await expect(page.getByRole('dialog', { name: 'Termin' }).locator('input, .btn.danger')).toHaveCount(0);
    // Fahrdienst bleibt nachlesbar, aber nur als Text: Gesichter zur Auswahl sähen aus, als führen beide
    await expect(page.getByRole('dialog', { name: 'Termin' })).toContainText('Bringt Nutzer 2');
    await expect(page.getByRole('group', { name: 'Wer fährt? (freiwillig)' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    const pin = page.getByRole('dialog', { name: 'Eltern-PIN' });
    const type = async (digits: string) => {
      for (const d of digits) await pin.getByRole('button', { name: d, exact: true }).click();
      await pin.getByRole('button', { name: 'OK' }).click();
    };
    await type('0000');
    await expect(pin.getByRole('alert')).toContainText('PIN falsch');
    await expect(pin.locator('.pin-dots')).toHaveCSS('animation-name', 'pin-shake');
    await page.screenshot({ path: 'test-results/pin-ipad.png' });
    await type('4711');
    await expect(pin).toHaveCount(0);
    await page.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('„Zahnarzt Wand“ gelöscht')).toBeVisible();
    const chip = page.getByRole('button', { name: 'Eltern-Modus beenden (sperren)' });
    await expect(chip).toContainText(/[12]:\d\d/);
    await chip.click();
    await expect(page.getByRole('button', { name: 'Eltern-Modus (PIN)' })).toBeVisible();
  });

  test('Eltern-PIN: Anlege-Knöpfe erst nach PIN (oder mit „Kinder dürfen anlegen“), Tastenfeld jedes Mal anders', async ({ page }) => {
    await adminApi('/pin', { pin: '4711' }, 'PUT');
    await adminApi('/settings', { wall: { kidsCreate: false } }, 'PUT');
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.evaluate(() => fetch('/api/pin/lock', { method: 'POST' })); // Eltern-Modus aus dem vorigen Test beenden
    await page.reload();
    const pin = page.getByRole('dialog', { name: 'Eltern-PIN' });
    const order = async () => {
      await page.getByRole('button', { name: 'Eltern-Modus (PIN)' }).click();
      const keys = await pin.locator('.pin-pad button').allTextContents();
      await pin.getByRole('button', { name: 'Schließen' }).click();
      return keys.join('');
    };
    const seen = new Set([await order(), await order(), await order()]);
    expect(seen.size).toBeGreaterThan(1);
    // gesperrt: kein „+“ (Leiste, Tage), keine Vorlagen, kein „+ Aufgabe“ – sie führten Kinder nur zur PIN
    await expect(page.locator('.tg')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Neu', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Termin am / })).toHaveCount(0);
    // leere Stelle im Raster legt nichts an – freie Stelle suchen (sonntags ist die letzte Spalte heute, mit Beispielterminen)
    const col = page.locator('.tcol').last();
    const spot = await col.evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (let y = r.top + 10; y < r.bottom - 10; y += 10) {
        const hit = document.elementFromPoint(r.left + 20, y);
        if (hit && el.contains(hit) && !hit.closest('.blk, button, a')) return { x: 20, y: y - r.top };
      }
      return null;
    });
    expect(spot).not.toBeNull();
    await col.click({ position: spot! });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Tag', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Gleich' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Termin eintragen' })).toHaveCount(0);
    await page.goto('/#/chores');
    await expect(page.locator('.board .card').first()).toBeVisible();
    await expect(page.locator('.add-todo')).toHaveCount(0);
    await expect(page.locator('.tpl-open')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/wand-gesperrt-ipad.png' });
    // nach der Eltern-PIN wieder da
    await page.getByRole('button', { name: 'Eltern-Modus (PIN)' }).click();
    for (const d of '4711') await pin.getByRole('button', { name: d, exact: true }).click();
    await pin.getByRole('button', { name: 'OK' }).click();
    await expect(page.locator('.add-todo').first()).toBeVisible();
    await expect(page.locator('.tpl-open').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Neu', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/wand-eltern-ipad.png' });
    // gesperrt, aber Kinder dürfen anlegen ⇒ Knöpfe sichtbar
    await page.getByRole('button', { name: 'Eltern-Modus beenden (sperren)' }).click();
    await expect(page.locator('.add-todo')).toHaveCount(0);
    await adminApi('/settings', { wall: { kidsCreate: true } }, 'PUT');
    await page.reload();
    await expect(page.locator('.add-todo').first()).toBeVisible();
    await adminApi('/settings', { wall: { kidsCreate: false } }, 'PUT');
  });

  test('Eltern-Modus endet nicht mitten im Tippen: Tippen im Formular verlängert ihn, Tippen auf die Tafel nicht', async ({ page }) => {
    await adminApi('/pin', { pin: '4711' }, 'PUT');
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.evaluate(() => fetch('/api/pin/lock', { method: 'POST' }));
    await page.reload();
    const extends_: string[] = [];
    page.on('request', (r) => {
      if (r.url().endsWith('/api/pin/extend')) extends_.push(r.url());
    });
    await page.getByRole('button', { name: 'Eltern-Modus (PIN)' }).click();
    const pin = page.getByRole('dialog', { name: 'Eltern-PIN' });
    for (const d of '4711') await pin.getByRole('button', { name: d, exact: true }).click();
    await pin.getByRole('button', { name: 'OK' }).click();
    await expect(page.getByRole('button', { name: 'Eltern-Modus beenden (sperren)' })).toBeVisible();
    await page.locator('.tg').click({ position: { x: 5, y: 5 } }); // Tafel ⇒ kein Verlängern
    expect(extends_).toHaveLength(0);
    await page.getByRole('button', { name: 'Neu', exact: true }).click();
    await page.getByText('Termin', { exact: true }).click();
    const form = page.getByRole('dialog');
    const done = page.waitForResponse((r) => r.url().endsWith('/api/pin/extend'));
    await form.getByRole('textbox').first().pressSequentially('Elternabend');
    const r = await done;
    expect((await r.json()).left).toBeGreaterThan(110_000);
    await expect(page.getByRole('button', { name: 'Eltern-Modus beenden (sperren)' })).toContainText(/[12]:\d\d/);
    expect(extends_).toHaveLength(1); // gedrosselt: nicht bei jedem Buchstaben
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Eltern-Modus beenden (sperren)' }).click();
  });

  test('Countdown in „Mein Tag“: „noch 3-mal schlafen“ bis zum Familien-Urlaub, ohne Monde; „Vorfreude“-Termin „übermorgen“; wird vorgelesen', async ({
    page,
  }) => {
    const day = localDay;
    await adminApi('/events', { title: 'Urlaub Ostsee', start: day(3), end: day(10), allDay: true, memberIds: [], vacation: true });
    await adminApi('/events', { title: 'Oma kommt', start: day(2), end: day(3), allDay: true, memberIds: [], countdown: true }); // Schalter „Vorfreude“
    await page.addInitScript(() => {
      (window as unknown as { spoken: string[] }).spoken = [];
      speechSynthesis.speak = (u: SpeechSynthesisUtterance) => {
        (window as unknown as { spoken: string[] }).spoken.push(u.text);
      };
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
    await page.getByRole('group', { name: 'Wer bist du?' }).getByRole('button').first().click();
    const card = page.locator('.soon-card', { hasText: 'Urlaub Ostsee' });
    await expect(card).toContainText('noch 3-mal schlafen');
    await expect(card).not.toContainText('🌙');
    expect(await card.evaluate((e) => getComputedStyle(e).boxShadow)).toContain('inset'); // Rand grenzt die Karte ab
    await page.screenshot({ path: 'test-results/countdown-ipad.png' });
    await expect(page.locator('.soon-card', { hasText: 'Oma kommt' })).toContainText('übermorgen!');
    await page.getByRole('button', { name: 'Vorlesen' }).click();
    // ohne Stimme vom Server (hier keine eingerichtet) liest die Gerätestimme
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken[0]))
      .toContain('Übermorgen: Oma kommt! Noch dreimal schlafen bis Urlaub Ostsee.');
    // X schließt „Mein Tag“ ⇒ Vorlesen hört sofort auf
    await page.evaluate(() => {
      const w = window as unknown as { stopped: number };
      w.stopped = 0;
      speechSynthesis.cancel = () => {
        w.stopped++;
      };
    });
    await page
      .getByRole('dialog', { name: /Mein Tag/ })
      .getByRole('button', { name: 'Schließen' })
      .click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { stopped: number }).stopped)).toBeGreaterThan(0);
  });

  test('Erster Start am Wand-iPad: Anleitung „Wand-iPad einrichten“ (Geführter Zugriff, Auto-Sperre, Laden) – einmal', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('seen')) {
        localStorage.removeItem('pk.kioskGuide');
        sessionStorage.setItem('seen', '1');
      }
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const guide = page.getByRole('dialog', { name: 'Wand-iPad einrichten' });
    for (const t of [
      'Geführter Zugriff',
      '„Automatische Sperre“ → „Nie“',
      'Automatische Sperre → 2 Minuten',
      '80 % Limit',
      'Zum Home-Bildschirm',
    ])
      await expect(guide).toContainText(t);
    await page.screenshot({ path: 'test-results/kiosk-ipad.png' });
    await guide.getByRole('button', { name: 'Fertig' }).click();
    await expect(guide).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.tg')).toBeVisible();
    await expect(guide).toHaveCount(0); // nur einmal
  });

  test('„Mein Tag“: sechs Karten in drei Tageszeiten passen samt Vorfreude und Stufe ganz aufs iPad', async ({ page }) => {
    const members = (await adminApi('/members', undefined, 'GET')) as { id: string; name: string }[];
    const kid = members[2]!;
    for (const [title, time] of [
      ['Zähne putzen', '07:00'],
      ['Anziehen', '07:15'],
      ['Frühstück essen', '12:00'],
      ['Händewaschen', '12:30'],
      ['Schlafanzug anziehen', '19:00'],
      ['Buch lesen', '19:30'],
    ])
      await adminApi('/todos', { title, list: 'chores', memberId: kid.id, repeat: 'daily', remind: { time } });
    for (const size of [IPAD, { width: 1376, height: 1032 }]) {
      // Test-iPad und 13"-Wand-iPad (quer)
      await page.setViewportSize(size);
      await page.goto('/#/calendar');
      await page.locator('nav').getByRole('button', { name: 'Mein Tag' }).click();
      await page.getByRole('group', { name: 'Wer bist du?' }).getByRole('button', { name: kid.name }).click();
      const day = page.getByRole('dialog', { name: `Mein Tag – ${kid.name}` });
      await expect(day.locator('h3', { hasText: 'Abends' })).toBeVisible();
      await expect(day.locator('.kid-rank')).toBeVisible();
      expect(await day.locator('.kid-rank').evaluate((e) => getComputedStyle(e).boxShadow)).toContain('inset'); // Stufe mit Rand
      const whole = await day.locator('.kid-card').evaluateAll(
        (els) =>
          els.slice(0, 6).filter((e) => {
            const r = e.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= innerHeight;
          }).length,
      );
      expect(whole).toBe(6);
      await page.keyboard.press('Escape');
    }
  });
});
