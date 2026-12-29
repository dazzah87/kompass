// Gemeinsames für alle Oberflächen-Tests: Anmeldung, Gerätegrößen, Schrift, frische Daten je Datei, kleine Helfer.
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2E_PORT } from '../playwright.config.ts';
import type { Problem } from '../shared/problems.ts';
import { now } from './clock.ts';

export { expect };
export const auth = (who: 'admin' | 'wall') => join(import.meta.dirname, '.auth', String(E2E_PORT), `${who}.json`);
export const IPAD = { width: 1180, height: 820 };
export const IPAD_PORTRAIT = { width: 820, height: 1180 };
export const IPHONE = { width: 390, height: 844 };

/** Antwort von Open-Meteo für Tests mit Wetter (`page.route('https://api.open-meteo.com/**', …)`) */
export const WEATHER = {
  current: { temperature_2m: 3.4, apparent_temperature: 1, weather_code: 3, is_day: 1, wind_speed_10m: 10 },
  daily: {
    time: ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'],
    weather_code: [3, 3, 61, 3],
    temperature_2m_max: [5.2, 6, 4, 3],
    temperature_2m_min: [-1.1, 2, 1, 0],
    precipitation_probability_max: [20, 50, 80, 10],
    sunrise: ['2026-12-17T08:14'],
    sunset: ['2026-12-17T15:53'],
  },
};

/** Für jeden Test: kein Wetter-Abruf, überall dieselbe breite Schrift (DejaVu Sans) – ungünstigster Fall fürs Layout
 *  und gleiche Ergebnisse lokal und in GitHub Actions (dort fehlen Apple-Schriften).
 *  Uhr im Browser: heute 12:00, läuft von dort normal weiter – kein Test hängt von der Tageszeit ab
 *  (abends ginge z. B. ein neuer Termin über Mitternacht). Tests mit eigener Uhr stellen sie selbst. */
/** Uhrzeit im Browser beim Start jedes Tests (heute 12:00) */
/** Schalter „Erweitert“ an (Verwaltung des Verwalters), solange der Test ihn nicht selbst umlegt */
export const erweitert = (page: Page) =>
  page.addInitScript(() => {
    if (localStorage.getItem('pk.advanced') === null) localStorage.setItem('pk.advanced', '1');
  });
/** Heute 12:00 in der Zone der Tests (playwright.config.ts stellt TZ für Testlauf, Server und Browser gleich) */
export const noon = () => new Date(now().setHours(12, 0, 0, 0));
/** Mittwoch dieser Woche 12:00 – für Tests, die „diese Schulwoche“ meinen (am Wochenende zeigt der Stundenplan schon die nächste) */
export const midweek = () => {
  const d = noon();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 2);
  return d;
};

/** iPad: die Personen oben sind zugeklappt – aufklappen */
export const openPeople = (page: Page) => page.locator('.family-bar.shut > .ring-btn').click();

/** Uhr auf Mittag, kein Internet: nur der Testserver antwortet. Für jede selbst geöffnete Seite (`browser.newContext`) aufrufen.
 *  Tests, die mehr brauchen, leiten selbst um (später angemeldet = zuerst gefragt) */
export async function preparePage(page: Page) {
  await page.clock.setSystemTime(noon());
  await page.route(
    (url) => /^https?:$/.test(url.protocol) && url.hostname !== 'localhost',
    (r) => r.abort(),
  );
}

export const test = base.extend<{ stable: void }>({
  stable: [
    async ({ page }, use) => {
      await preparePage(page);
      // Testumgebung ohne Netz zu OpenHolidays: Ferien gelten als vorhanden (sonst stünde überall „Schulferien fehlen“); eigene Tests leiten selbst um
      await page.route('**/api/holidays/health', (r) => r.fulfill({ json: { schoolMissing: false, error: null, fetchedAt: null } }));
      // … ebenso in den fertigen Hinweisen des Servers; Tests mit eigenen Hinweisen nutzen `withProblems`
      await page.route('**/api/problems', async (r) => {
        const list = (await (await r.fetch()).json()) as Problem[];
        await r.fulfill({ json: list.filter((p) => p.id !== 'holidays') });
      });
      // Wand-iPad-Anleitung gilt in den Tests als gesehen (eigener Test in wand.spec.ts zeigt sie)
      await page.addInitScript(() => {
        try {
          localStorage.setItem('pk.kioskGuide', '1');
        } catch {
          /* egal */
        }
      });
      await page.addInitScript(() =>
        document.addEventListener('DOMContentLoaded', () => {
          const s = document.createElement('style');
          s.textContent = '* { font-family: "DejaVu Sans", sans-serif !important; }';
          document.head.appendChild(s);
        }),
      );
      await use();
      // Umgeleitete Abrufe (page.route) können nach Testende noch laufen – sonst „Response has been disposed“ (wackelt in GitHub)
      await page.unrouteAll({ behavior: 'ignoreErrors' });
    },
    { auto: true },
  ],
});

/** Jede Testdatei beginnt mit dem Datenstand aus setup.ts (keine Reste anderer Dateien) */
export function freshData() {
  test.beforeAll(async () => {
    await adminApi('/test/reset');
  });
}

/** Ansicht wählen: iPad/Rechner per Umschalter, iPhone per Menü */
export async function chooseView(page: Page, name: string) {
  await page.locator('.hdr-ctrl').waitFor();
  const tabs = page.getByRole('tablist', { name: 'Ansicht' });
  // Nach setViewportSize rendert React die Kopfzeile erst kurz danach um: nach der Breite gehen (iPhone-Grenze 760 px wie in App.tsx), nicht nach dem, was gerade noch sichtbar ist
  if ((page.viewportSize()?.width ?? 1180) > 760) return tabs.getByRole('tab', { name, exact: true }).click();
  // iPhone: der Zeitraum ist der Knopf für die Ansicht (CompactControls.tsx)
  await page.getByRole('button', { name: /Ansicht wählen/ }).click();
  await page.locator('.menu-item', { hasText: name }).first().click();
}

/** Zeitraster ganz nach oben (vor dem Ziehen eines Termins): sonst liegt „↑ 1 früher“ (Termin 7 Uhr aus setup.ts) mittig
 *  über dem oberen Rand des Kastens – donnerstags genau über der Heute-Spalte, und der Griff träfe die Pille statt den Termin */
export async function gridToTop(page: Page) {
  await page.locator('.tg-body').evaluate((el) => el.scrollTo({ top: 0 }));
  await expect(page.locator('.tg-earlier')).toHaveCount(0);
}

/** Termin heute per API anlegen (aus der Seite heraus, damit Anmeldung und Herkunft stimmen) */
export async function addEventToday(
  page: Page,
  title: string,
  h: number,
  m: number,
  minutes: number,
  memberIds: string[] = [],
): Promise<string> {
  return page.evaluate(
    async ({ title, h, m, minutes, memberIds }) => {
      const s = new Date();
      s.setHours(h, m, 0, 0);
      const r = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          start: s.toISOString(),
          end: new Date(+s + minutes * 60_000).toISOString(),
          allDay: false,
          memberIds,
        }),
      });
      return ((await r.json()) as { id: string }).id; // zum Aufräumen: adminApi(`/events/${id}`, undefined, 'DELETE')
    },
    { title, h, m, minutes, memberIds },
  );
}

/** Termin heute anlegen, BEVOR die Seite geöffnet wird – spart das Neuladen. In Safaris Technik brach ein Neuladen direkt nach
 *  dem Öffnen öfter ab („Frame load interrupted“), deshalb Testdaten möglichst so anlegen (Aufgaben: `adminApi('/todos', …)`). */
export async function seedEventToday(title: string, h: number, m: number, minutes: number, memberIds: string[] = []): Promise<string> {
  const s = now();
  s.setHours(h, m, 0, 0);
  const end = new Date(+s + minutes * 60_000);
  return (
    (await adminApi('/events', { title, start: s.toISOString(), end: end.toISOString(), allDay: false, memberIds })) as { id: string }
  ).id;
}

/** Nichts ragt seitlich heraus, und die Pille des aktuellen Zeitraums ist ganz sichtbar */
export async function expectTidyHeader(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // iPhone: Zeitraum als Knopf in einer Zeile – ganz sichtbar, Text nicht gekürzt
  if ((page.viewportSize()?.width ?? 1180) <= 760) {
    const text = page.locator('.period-btn .period-text');
    await expect(text).toBeVisible();
    expect(await text.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), 'Zeitraum ungekürzt').toBe(true);
    return;
  }
  const pill = page.locator('.pills .pill.on');
  await expect(pill).toBeVisible();
  const [box, row] = [await pill.boundingBox(), await page.locator('.pills').boundingBox()];
  expect(box!.x + box!.width).toBeLessThanOrEqual(row!.x + row!.width + 1);
  expect(box!.y).toBeLessThan(row!.y + row!.height);
}

/** API als Admin aus Node (z. B. in beforeAll, ohne Seite) */
export async function adminApi(path: string, body?: unknown, method = 'POST') {
  const cookie = (JSON.parse(readFileSync(auth('admin'), 'utf8')) as { cookies: { name: string; value: string }[] }).cookies
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
  const base = `http://localhost:${E2E_PORT}`;
  const r = await fetch(`${base}/api${path}`, {
    method,
    headers: { Cookie: cookie, Origin: base, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`);
  return r.json() as Promise<unknown>;
}

/** Zeile nach links wischen (Löschen bei Aufgaben/Listen) – mit der Maus wie mit dem Finger */
export async function swipeLeft(page: Page, row: Locator) {
  const b = (await row.boundingBox())!;
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.1, y, { steps: 8 });
  await page.mouse.up();
}

/** Merkt im Browser jeden fetch-Aufruf („METHODE /pfad“) schon beim Absenden – vor page.goto aufrufen.
 *  So lässt sich „es ging keine Anfrage ab“ sicher prüfen, ohne auf eine Antwort oder feste Zeit zu warten. */
export const trackFetches = (page: Page) =>
  page.addInitScript(() => {
    const calls: string[] = [];
    (window as unknown as { fetchCalls: string[] }).fetchCalls = calls;
    const original = window.fetch;
    window.fetch = (input, init) => {
      const req = input instanceof Request ? input : undefined;
      calls.push(`${(init?.method ?? req?.method ?? 'GET').toUpperCase()} ${new URL(req?.url ?? String(input), location.href).pathname}`);
      return original.call(window, input, init);
    };
  });
/** Wie viele fetch-Aufrufe seit dem Laden der Seite auf das Muster passen (trackFetches vorher) */
export const fetchCount = (page: Page, pattern: RegExp) =>
  page.evaluate(
    (src) => (window as unknown as { fetchCalls: string[] }).fetchCalls.filter((c) => new RegExp(src).test(c)).length,
    pattern.source,
  );

/** Hinweise des Servers um eigene ergänzen (gebaut mit denselben Regeln aus shared/, wie server/problems.ts sie nutzt).
 *  `extra` wird bei jeder Abfrage neu gerufen – so lässt sich ein Hinweis mitten im Test erscheinen lassen. */
export async function withProblems(page: Page, extra: () => Problem[]) {
  await page.route('**/api/problems', async (r) => {
    const list = (await (await r.fetch()).json()) as Problem[];
    await r.fulfill({ json: [...extra(), ...list.filter((p) => p.id !== 'holidays')] });
  });
}

/** Mausrad über `target` (z. B. einem Cover oder Termin): die nächste Scrollfläche darüber muss sich bewegen –
 *  Kindelemente dürfen das Rad nicht verschlucken. */
export async function expectWheelScrolls(page: Page, target: Locator, dy = 400) {
  await target.scrollIntoViewIfNeeded();
  const scroller = await target.evaluateHandle((el) => {
    for (let e: HTMLElement | null = el.parentElement; e; e = e.parentElement) {
      const oy = getComputedStyle(e).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && e.scrollHeight > e.clientHeight + 1) return e;
    }
    return document.scrollingElement as HTMLElement;
  });
  const top = () => scroller.evaluate((e) => (e as HTMLElement).scrollTop);
  const before = await top();
  await target.hover();
  await page.mouse.wheel(0, dy);
  await expect.poll(top).toBeGreaterThan(before);
}

/** Design für diesen Test festlegen, ohne die gemeinsamen Einstellungen zu ändern (Design gilt für alle Geräte) */
export const forceTheme = (page: Page, theme: 'light' | 'dark') =>
  page.route('**/api/settings', async (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    const s = (await (await r.fetch()).json()) as Record<string, unknown>;
    await r.fulfill({ json: { ...s, theme } });
  });

/** Wartet, bis alle laufenden Übergänge und Bewegungen zu Ende sind – statt einer geratenen Wartezeit (Endlos-Bewegungen zählen nicht) */
export const settled = (page: Page) =>
  page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    await frame();
    await frame(); // eben Ausgelöstes ist jetzt gestartet
    const running = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(running.map((a) => a.finished.catch(() => undefined)));
  });

/** Termin im Raster anfassen: Finger drauf und halten, bis er sich ziehen lässt. Gibt die Lage beim Anfassen zurück */
export async function grab(page: Page, blk: Locator) {
  const box = (await blk.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 10);
  await page.mouse.down();
  await expect(blk).toHaveClass(/dragging/);
  return box;
}
