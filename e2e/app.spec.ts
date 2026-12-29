// Ganze App: Leiste, Fenster und Menüs, Laden bei Bedarf, Ruhemodus, Mitteilungen.
import { test, expect, erweitert, auth, adminApi, forceTheme, noon, IPAD, IPHONE, freshData, openPeople } from './helpers.ts';
import { now } from './clock.ts';

freshData();

test.describe('App', () => {
  test.use({ storageState: auth('admin') });

  test('Kompass „Start“ ist der erste Punkt der Leiste und öffnet die Startseite', { tag: '@safari' }, async ({ page }) => {
    for (const size of [IPAD, IPHONE]) {
      await page.setViewportSize(size);
      await page.goto('/#/chores');
      const start = page.locator('.side .nav-btn:visible').first();
      await expect(start).toHaveText('Start');
      await expect(start).not.toHaveClass(/active/);
      await start.click();
      await expect(page).toHaveURL(/#\/start$/);
      await expect(start).toHaveClass(/active/);
      await expect(start).toHaveAttribute('aria-current', 'page');
    }
  });

  test('iPad-Leiste: alle Punkte im selben Raster, mit wenigen wie mit allen Bereichen', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    const btns = page.locator('.side .nav-btn:visible');
    const steps = () =>
      btns.locator('> svg').evaluateAll((els) => {
        const mids = els.map((e) => e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2);
        return mids.slice(1).map((y, i) => Math.round(y - mids[i]!));
      });
    try {
      for (const on of [false, true]) {
        await adminApi('/settings', { features: { vacation: on, contacts: on, home: on } }, 'PUT');
        await page.goto('/#/calendar');
        await page.reload();
        await expect(btns).toHaveCount(on ? 8 : 5);
        expect(new Set(await steps())).toEqual(new Set([78]));
      }
    } finally {
      await adminApi('/settings', { features: { vacation: false, contacts: false, home: false } }, 'PUT');
    }
  });

  test('Kompass steht auf Höhe der Uhrzeit', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const mitte = async (sel: string) => {
      const b = (await page.locator(sel).first().boundingBox())!;
      return b.y + b.height / 2;
    };
    for (const seite of ['calendar', 'chores', 'settings']) {
      await page.goto(`/#/${seite}`);
      await expect(page.locator('.hdr-title .clock')).toBeVisible();
      expect(Math.abs((await mitte('.side .compass-mark')) - (await mitte('.hdr-title .clock'))), seite).toBeLessThanOrEqual(1);
    }
  });

  test('iPhone: Kopfzeile ohne Uhr, Datum neben dem Titel', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPHONE);
    for (const seite of ['chores', 'lists']) {
      await page.goto(`/#/${seite}`);
      const titel = page.locator('.hdr-title h1');
      const datum = page.locator('.hdr-title .hdr-date');
      await expect(datum).toBeVisible();
      await expect(page.locator('.hdr-title .clock')).toHaveCount(0); // die Uhr steht in der Statusleiste
      const t = (await titel.boundingBox())!;
      const d = (await datum.boundingBox())!;
      expect(d.x, seite).toBeGreaterThan(t.x + t.width); // rechts daneben …
      expect(d.y, seite).toBeLessThan(t.y + t.height); // … in derselben Zeile
      expect(d.x + d.width, seite).toBeLessThanOrEqual(IPHONE.width); // nie über den Rand
    }
    await page.goto('/#/settings');
    await expect(page.locator('.hdr-date')).toHaveCount(0);
  });

  test('Schrift Nunito liegt der App bei und lädt ohne Internet (inkl. Umlaute)', async ({ page }) => {
    await page.goto('/#/calendar');
    await page.locator('.dayhead').first().waitFor();
    const loaded = await page.evaluate(async () => (await document.fonts.load('700 16px Nunito', 'Zähne Größe')).length);
    expect(loaded).toBeGreaterThan(0);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font'))).toMatch(/^\s*Nunito/);
  });

  test('Formstil „Fläche & Kreis“: Knöpfe ganz rund, Termine weich, „Mein Tag“ mit eigenen Stufen', async ({ page }) => {
    await page.goto('/#/calendar');
    const radius = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
    expect(await radius('.hdr-ctrl .ctl')).toBeGreaterThan(40); // Pille
    expect(await radius('.seg button')).toBeGreaterThan(40);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--radius-md').trim())).toBe('10px'); // Inhalt weich
    // Personen-Streifen: eigener Strich in der Karte, nicht abgeschnitten
    const bar = await page
      .locator('.adbar.u-stripe, .blk.u-stripe')
      .first()
      .evaluate((e) => [getComputedStyle(e, '::after').width, getComputedStyle(e, '::after').left]);
    expect(bar).toEqual(['4px', '4px']);
    // „Mein Tag“: eigene, weiche Stufen (die Schrift erzwingen die Tests überall als DejaVu)
    const kid = await page.evaluate(() => {
      const el = document.createElement('div');
      el.className = 'kidday';
      el.style.display = 'none';
      document.body.appendChild(el);
      const s = getComputedStyle(el);
      const md = s.getPropertyValue('--radius-md').trim();
      el.remove();
      return md;
    });
    expect(kid).toBe('14px');
  });

  test('Personen-Filter: „Alle“ hervorgehoben; alle einzeln gewählt ⇒ wieder „Alle“', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const bar = page.getByRole('group', { name: 'Wessen Termine anzeigen' });
    await openPeople(page);
    const alle = bar.getByRole('button', { name: 'Alle anzeigen' });
    await expect(alle).toHaveAttribute('aria-pressed', 'true');
    const people = bar.locator('.ring-btn:not(.active)');
    const n = await people.count();
    expect(n).toBeGreaterThan(1);
    await people.nth(0).click();
    await expect(alle).toHaveAttribute('aria-pressed', 'false');
    await expect(bar.locator('.ring-btn.dim')).toHaveCount(n - 1); // übrige grau
    await expect(bar.locator('.ring-badge')).toHaveCount(1); // gewählte mit Haken
    for (let i = 1; i < n; i++) await bar.locator('.ring-btn').nth(i).click();
    await expect(alle).toHaveAttribute('aria-pressed', 'true');
    await expect(bar.locator('.ring-badge')).toHaveCount(0);
    await expect(bar.locator('.ring-btn.dim')).toHaveCount(0);
  });

  test('Personen oben: „Alle“ klappt auf, nach fünf Sekunden wieder zu; gefiltert bleibt das Gesicht stehen', async ({ page }) => {
    await page.clock.install({ time: noon() });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const bar = page.getByRole('group', { name: 'Wessen Termine anzeigen' });
    const all = bar.locator('> .ring-btn');
    const people = bar.locator('.fold-item');
    await expect(all).toHaveAttribute('aria-expanded', 'false');
    await expect(all).toHaveAccessibleName('Personen – alle');
    await expect(people.first()).toBeHidden();
    await expect(bar.locator('.fold-ring circle')).toHaveCount(await people.count());

    await all.click();
    await expect(people.first()).toBeVisible();
    await page.clock.runFor(3000);
    await people.nth(1).getByRole('button').click(); // jedes Tippen verlängert
    await page.clock.runFor(4000);
    await expect(all).toHaveAttribute('aria-expanded', 'true');
    await page.clock.runFor(1500);
    await expect(all).toHaveAttribute('aria-expanded', 'false');
    await expect(people.nth(1)).toBeVisible(); // gefiltert: das Gesicht liegt auf „Alle“
    await expect(people.first()).toBeHidden();
    await expect(all).toHaveAccessibleName(/^Personen – nur /);

    await all.click();
    await all.click(); // offen: „Alle“ hebt den Filter auf und klappt zu
    await expect(all).toHaveAccessibleName('Personen – alle');
    await expect(people.nth(1)).toBeHidden();
  });

  test('Essensplaner entfernt: kein „Essen“ in der Leiste, alte Adresse landet im Kalender', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/meals');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    await expect(page.locator('.nav-btn', { hasText: 'Essen' })).toHaveCount(0);
    await expect(page.locator('.nav-btn', { hasText: 'Kalender' })).toHaveClass(/active/);
  });

  test('Seltenes lädt erst beim Öffnen (kleineres Startpaket)', async ({ page }) => {
    // Anfragen der Seite mitschreiben (die Ladezeit-Messung des Browsers ist bei gestellter Uhr leer)
    const loaded: string[] = [];
    page.on('request', (r) => {
      if (/\/assets\/.+\.js$/.test(r.url())) loaded.push(r.url().split('/').pop()!);
    });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.blk').first()).toBeVisible();
    expect(loaded.some((n) => n.startsWith('index-'))).toBe(true); // Mitschrift funktioniert
    expect(loaded.some((n) => n.startsWith('settings-'))).toBe(false);
    await page.goto('/#/settings');
    await expect(page.locator('.tab').first()).toBeVisible();
    expect(loaded.some((n) => n.startsWith('settings-'))).toBe(true);
  });

  test('Fenster und Menüs liegen über der ganzen Seite, auch aus einer Karte heraus', { tag: '@safari' }, async ({ page }) => {
    await erweitert(page);
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Verwaltung' }).click();
    await page.locator('.pane .card').getByRole('button', { name: 'Passwort' }).first().click();
    const bg = page.locator('.modal-bg');
    await expect(bg).toBeVisible();
    expect(await bg.evaluate((el) => el.parentElement === document.body)).toBe(true);
    expect(await bg.boundingBox()).toMatchObject({ x: 0, y: 0, width: IPAD.width, height: IPAD.height });
    await page.getByRole('button', { name: 'Schließen' }).click();
    await page.setViewportSize(IPHONE); // Ansicht-Menü gibt es am iPhone; iPad/Rechner haben den Umschalter
    await page.goto('/#/calendar');
    await page.getByRole('button', { name: /Ansicht wählen/ }).click();
    expect(await page.locator('.popover').evaluate((el) => el.parentElement === document.body)).toBe(true);
  });

  test('Menü am Knopf: oberste Ebene, unter dem Knopf, Esc und erneutes Tippen schließen', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    const btn = page.getByRole('button', { name: /Ansicht wählen/ });
    await btn.click();
    const menu = page.locator('.popover');
    await expect(menu).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(await menu.evaluate((el) => el.matches(':popover-open'))).toBe(true);
    const [b, m] = [(await btn.boundingBox())!, (await menu.boundingBox())!];
    expect(m.y).toBeGreaterThanOrEqual(b.y + b.height); // hängt unter dem Knopf (Anchor Positioning)
    expect(m.x + m.width).toBeLessThanOrEqual(IPHONE.width); // im Bild
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(btn).toBeFocused(); // Fokus zurück zum Knopf
    await btn.click();
    await expect(menu).toBeVisible();
    await btn.click(); // erneut tippen schließt (öffnet nicht gleich wieder)
    await expect(menu).toHaveCount(0);
  });

  test('Design steht vor dem ersten Bild: dunkles Wand-iPad blitzt beim Start nicht hell auf', { tag: '@safari' }, async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    // erst wenn die App ihr Design gemerkt hat – sonst überschreibt sie „dark“ gleich wieder (wackelte in Safari)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('pk.theme'))).not.toBeNull();
    await page.evaluate(() => localStorage.setItem('pk.theme', 'dark'));
    // Anmeldung und Einstellungen kommen spät – bis dahin muss das gemerkte Design gelten
    await page.route('**/api/auth/**', async (r) => {
      await new Promise((go) => setTimeout(go, 1500));
      await r.continue();
    });
    await page.reload({ waitUntil: 'domcontentloaded' }); // Anmeldung hängt noch – nur theme-boot.js hat gewirkt
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    await expect(page.locator('.hdr')).toBeVisible();
    // danach gilt das eingestellte Design, und das Gerät merkt es sich für den nächsten Start
    const shown = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(await page.evaluate(() => localStorage.getItem('pk.theme'))).toBe(shown);
  });

  test('Bewegung: weiche Kurve, bei „Bewegung reduzieren“ sofort', async ({ page }) => {
    await page.setViewportSize(IPAD);
    const prop = (n: string) => page.evaluate((x) => getComputedStyle(document.documentElement).getPropertyValue(x).trim(), n);
    await page.goto('/#/calendar');
    await expect(page.locator('.hdr')).toBeVisible();
    expect(await prop('--ease')).toMatch(/^cubic-bezier\(0?\.2, ?0?\.7/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await prop('--dur')).toMatch(/^(0?\.01s|10ms)$/);
  });

  test('Ruhemodus nachts: nach 2 Min. große Uhr, Tippen weckt', async ({ page }) => {
    const night = now();
    night.setHours(23, 0, 0, 0);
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

  test('Familienfotos: in den Einstellungen anschalten und hochladen, im Ruhemodus nur in der ersten Stunde', async ({ page }) => {
    const night = now();
    night.setHours(22, 0, 0, 0);
    await page.clock.install({ time: night });
    await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ quiet: 'on' })));
    await page.setViewportSize(IPAD);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    const row = page.locator('.set-row', { hasText: 'Familienfotos' });
    await expect(row.locator('.scope')).toHaveText('Alle Geräte');
    const album = page.getByTestId('album');
    await expect(album).toHaveCount(0); // anfangs aus
    await row.getByRole('switch', { name: 'Familienfotos' }).click();
    await expect(album).toContainText('Noch keine Fotos');
    // Querformat 3000×2000 wie vom Handy (Himmel, Sonne, Hügel) – die App verkleinert vor dem Hochladen
    const b64 = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 3000;
      c.height = 2000;
      const x = c.getContext('2d')!;
      const sky = x.createLinearGradient(0, 0, 0, 2000);
      sky.addColorStop(0, '#f6a95c');
      sky.addColorStop(0.6, '#f7d9a8');
      sky.addColorStop(1, '#6f8f5a');
      x.fillStyle = sky;
      x.fillRect(0, 0, 3000, 2000);
      x.fillStyle = '#fff3c4';
      x.beginPath();
      x.arc(2100, 800, 220, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#4f6b3e';
      x.beginPath();
      x.moveTo(0, 1500);
      x.quadraticCurveTo(900, 1100, 1800, 1450);
      x.quadraticCurveTo(2500, 1700, 3000, 1350);
      x.lineTo(3000, 2000);
      x.lineTo(0, 2000);
      x.fill();
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9));
      return new Promise<string>((r) => {
        const f = new FileReader();
        f.onload = () => r(String(f.result).split(',')[1] ?? '');
        f.readAsDataURL(blob);
      });
    });
    const post = page.waitForResponse((r) => r.url().endsWith('/api/album') && r.request().method() === 'POST');
    await album.locator('input[type=file]').setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') });
    const res = await post;
    expect(res.status()).toBe(200);
    expect((await res.request().postDataBuffer())!.length).toBeLessThan(2 * 1024 * 1024);
    await expect(album.locator('img')).toHaveCount(1);
    await expect(album).toContainText('1 von 40');
    await page
      .locator('.card', { has: page.getByRole('heading', { name: 'Nachts' }) })
      .screenshot({ path: 'test-results/familienfotos-einstellung-ipad.png' });

    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    await page.clock.fastForward('02:10');
    const quiet = page.getByTestId('quiet');
    await expect(quiet.getByTestId('quiet-photo')).toBeVisible();
    await expect(quiet).toContainText('22:02');
    await page.clock.runFor(3000); // Einblenden abwarten
    await page.screenshot({ path: 'test-results/familienfotos-ruhemodus-ipad.png', animations: 'disabled' });
    await page.clock.fastForward('58:00'); // 23 Uhr: erste Stunde vorbei ⇒ nur noch die Uhr
    await expect(quiet).toContainText('23:00');
    await expect(quiet.getByTestId('quiet-photo')).toHaveCount(0);
    await quiet.click();

    // Entfernen mit „Rückgängig“-Frist, danach ist das Foto weg; Schalter wieder aus für die übrigen Tests
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    const del = page.waitForResponse((r) => r.url().includes('/api/album/') && r.request().method() === 'DELETE');
    await album.getByRole('button', { name: 'Foto entfernen' }).click();
    await expect(album.locator('img')).toHaveCount(0);
    await page.clock.runFor(7000);
    expect((await del).status()).toBe(200);
    await row.getByRole('switch', { name: 'Familienfotos' }).click();
    await expect(album).toHaveCount(0);
  });

  test('Abendmodus ab 19 Uhr: warmer Schleier, Tippen geht hindurch; in den Einstellungen abschaltbar', async ({ page }) => {
    const evening = now();
    evening.setHours(19, 30, 0, 0);
    await page.clock.install({ time: evening });
    await page.addInitScript(() => localStorage.setItem('pk.prefs', JSON.stringify({ quiet: 'on' })));
    await forceTheme(page, 'light');
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const dim = page.getByTestId('evening');
    await expect(dim).toHaveCount(1);
    // Grautext abends dunkler, damit er unter dem Schleier lesbar bleibt (theme.css [data-evening])
    await expect(page.locator('html')).toHaveAttribute('data-evening', '');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--muted').trim())).toBe('#4d5e62');
    await page.clock.runFor(3500); // Einblenden abwarten
    await page.screenshot({ path: 'test-results/abendmodus-ipad.png', animations: 'disabled' });
    await page.locator('.nav-btn', { hasText: 'Aufgaben' }).first().click(); // Schleier fängt nichts ab
    await expect(page).toHaveURL(/#\/chores$/);
    await page.goto('/#/settings');
    await page.locator('.tab', { hasText: 'Anzeige' }).click();
    const row = page.locator('.set-row', { hasText: 'Abendmodus' }).last();
    await expect(row.locator('.scope')).toHaveText('Alle Geräte');
    await expect(row.getByLabel('Abendmodus ab')).toHaveValue('19');
    await row.screenshot({ path: 'test-results/abendmodus-einstellung-ipad.png' });
    await row.getByLabel('Abendmodus ab').selectOption('20');
    await expect(dim).toHaveCount(0); // erst ab 20 Uhr
    await row.getByLabel('Abendmodus ab').selectOption('19');
    await expect(dim).toHaveCount(1);
    await row.getByRole('switch', { name: 'Abendmodus' }).click();
    await expect(dim).toHaveCount(0);
    await row.getByRole('switch', { name: 'Abendmodus' }).click(); // für die übrigen Tests wieder an
    await expect(dim).toHaveCount(1);
  });

  test('Uhren im Test gleich: Browser steht auf 12:00 Ortszeit, Server rechnet mit demselben Tag', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    const browser = await page.evaluate(() => ({ hour: new Date().getHours(), day: new Date().toLocaleDateString('sv-SE') }));
    expect(browser.hour).toBe(12); // noon() im Testlauf und die Uhr im Browser in derselben Zone
    // startedAt kommt aus der Uhr des Servers (der Date-Kopf der Antwort wäre die echte Zeit)
    const { startedAt } = (await (await page.request.get('/api/health')).json()) as { startedAt: string };
    const serverDay = new Date(startedAt).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    expect(browser.day).toBe(serverDay);
    await expect(page.locator('.hdr')).toContainText('12:00');
  });

  test('Abendmodus: an Eltern-Handys mit „Auto“ nie', async ({ page }) => {
    const late = now();
    late.setHours(21, 0, 0, 0);
    await page.clock.install({ time: late });
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    await expect(page.locator('.main')).toBeVisible();
    await expect(page.getByTestId('evening')).toHaveCount(0); // Auto + kein Wand-Login
  });

  test('Mitteilung angetippt, Kompass schon offen: wechselt zur passenden Seite', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await expect(page.locator('.nav-btn').first()).toBeVisible();
    const send = (url: string) =>
      page.evaluate(
        (u) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'kompass-open', url: u } })),
        url,
      );
    await send('/#/chores');
    await expect(page).toHaveURL(/#\/chores$/);
    await expect(page.locator('.board')).toBeVisible();
    await send('https://evil.example/#/lists'); // fremde Adresse: ignorieren
    await page.waitForTimeout(200);
    await expect(page).toHaveURL(/#\/chores$/);
  });

  test('iPhone: höchstens vier Bereiche + „Mehr“; Weiteres im „Mehr“-Menü; kurze Namen; Einkaufsliste eigenständig', async ({ page }) => {
    await adminApi('/settings', { features: { vacation: true, contacts: true, shopping: true } }, 'PUT');
    await page.setViewportSize(IPHONE);
    await page.goto('/#/calendar');
    const nav = page.getByRole('navigation', { name: 'Navigation' });
    await expect(nav.getByRole('button', { name: 'Schule' })).toBeVisible();
    await expect(nav.getByRole('button', { name: 'Vorfreude' })).toBeHidden();
    const over = await page.evaluate(() =>
      [...document.querySelectorAll('.nav-label')].some((e) => e.scrollWidth > e.clientWidth + 1 && (e as HTMLElement).offsetParent),
    );
    expect(over).toBe(false); // keine abgeschnittenen Namen
    await nav.getByRole('button', { name: 'Mehr' }).click();
    const menu = page.getByRole('group', { name: 'Mehr' });
    await expect(menu.getByRole('button')).toHaveText([/Listen/, /Vorfreude/, /Lokales/, /Einstellungen/]); // Entwurf Startseite belegt einen der vier Plätze;
    await page.screenshot({ path: 'test-results/iphone-mehr.png' });
    await menu.getByRole('button', { name: /Lokales/ }).click();
    await expect(page).toHaveURL(/#\/contacts$/);
    await expect(nav.getByRole('button', { name: 'Mehr' })).toHaveClass(/active/);
    // Einkaufsliste
    await page.goto('/#/lists');
    await expect(page.locator('.card h2', { hasText: 'Einkauf' })).toBeVisible();
    await adminApi('/settings', { features: { vacation: false, contacts: false, shopping: false } }, 'PUT');
  });
});

test.describe('Absturzschutz', () => {
  test.use({ storageState: auth('admin') });
  test('kaputte Daten: Hinweis mit „Neu laden“ statt weißer Seite, Meldung an den Rechner; Leiste bleibt bedienbar', async ({ page }) => {
    await page.setViewportSize(IPAD);
    // ein Termin mit kaputten Daten (z. B. nach einem Fehler auf dem Rechner): Personen sind keine Liste (fehlen sie nur, zählt er als „für alle“)
    await page.route(/\/api\/events\?/, async (r) => {
      const res = await r.fetch();
      const list = (await res.json()) as Record<string, unknown>[];
      await r.fulfill({ response: res, json: [...list, { ...list[0], id: 'kaputt', memberIds: 5 }] });
    });
    const report = page.waitForRequest((q) => q.url().endsWith('/api/client-error') && q.method() === 'POST');
    await page.goto('/#/calendar');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Hier hat etwas nicht geklappt.');
    expect((await report).postDataJSON()).toMatchObject({ view: 'calendar' });
    // andere Bereiche gehen weiter
    await page.locator('nav').getByRole('button', { name: 'Aufgaben' }).click();
    await expect(alert).toHaveCount(0);
    await expect(page.locator('.board')).toBeVisible();
    // Neu laden, wenn die Daten wieder stimmen
    await page.unroute(/\/api\/events\?/);
    await page.locator('nav').getByRole('button', { name: 'Kalender' }).click();
    await expect(alert).toBeVisible();
    await alert.getByRole('button', { name: 'Neu laden' }).click();
    await expect(page.locator('.tg')).toBeVisible();
  });
});

test.describe('Tagwechsel', () => {
  test.use({ storageState: auth('admin') });
  test('um Mitternacht: Kalender springt von „heute“ auf den neuen Tag, Termine laden neu – ohne Neuladen der Seite', async ({ page }) => {
    const late = now();
    late.setHours(23, 59, 0, 0);
    await page.clock.install({ time: late });
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    await page.getByRole('tablist', { name: 'Ansicht' }).getByRole('tab', { name: 'Tag', exact: true }).click();
    const pill = page.locator('.pills .pill.on');
    const today = await pill.innerText();
    // Kalender zeigt keine Aufgaben mehr (Personen oben ohne Ring) ⇒ die Termine sind die aktive Abfrage, die neu laden muss
    const reload = page.waitForRequest((r) => new URL(r.url()).pathname === '/api/events' && r.method() === 'GET');
    await page.clock.runFor(2 * 60_000);
    await reload;
    await expect(pill).not.toHaveText(today);
    await expect(page.getByRole('region', { name: 'Jetzt' })).toBeVisible(); // der neue Tag ist „heute“
  });
});

test.describe('Gesichter', () => {
  test.use({ storageState: auth('admin') });
  test('Person ohne Foto und Symbol: ein Tier-Symbol statt Kürzel (Kopfzeile)', async ({ page }) => {
    await page.setViewportSize(IPAD);
    await page.goto('/#/calendar');
    // Kopfzeile: das Gesicht steht direkt im Knopf der Person
    await openPeople(page);
    const face = page.locator('.family-bar').getByRole('button', { name: 'Nutzer 1' });
    await expect(face).toHaveText(/^(🦊|🐻|🐼|🐨|🦁|🐯|🐸|🐰|🐱|🐶|🦉|🐧)$/u);
    await expect(face.locator('.initial')).toHaveCount(0);
  });
});
