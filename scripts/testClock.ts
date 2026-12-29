// Feste Uhr für Tests: Date (und nur Date) zeigt eine vorgegebene Zeit und läuft von dort normal weiter. So hängt kein Test
// daran, ob GitHub ihn mittags, kurz vor Mitternacht oder an Weihnachten startet. Zeitgeber und performance bleiben echt.
// Unit-Tests: server/test-setup.ts. Browser-Tests: Testdateien fragen `now()` aus e2e/clock.ts, der Testserver bekommt die
// Uhr über scripts/testServer.ts, der Browser über page.clock (e2e/helpers.ts). Im Browser-Testlauf selbst bleibt das globale
// Date echt: Playwright rechnet damit seine Browser-Uhr aus und käme sonst durcheinander (Regel dazu in eslint.config.js).
// Anderer Tag zum Ausprobieren: TEST_NOW=2026-12-31T23:00 npx playwright test · TEST_NOW=echt = echte Uhr.
// Dateien tragen weiter die echte Zeit: Unit-Tests, die das Alter von Dateien prüfen, passen nur zu einer Uhr in der Vergangenheit.

/** Gewöhnlicher Mittwochmittag mitten im Monat, kein Feiertag in der Nähe */
export const DEFAULT_NOW = '2026-12-09T12:00';

/** Abstand zur echten Uhr in ms. Einmal bestimmt und über die Umgebung vererbt: Testlauf und Testserver gehen gleich. */
function offset(): number {
  if (process.env.TEST_CLOCK_OFFSET === undefined) {
    const want = process.env.TEST_NOW ?? DEFAULT_NOW;
    const ms = want === 'echt' ? 0 : new Date(want).getTime() - Date.now();
    if (Number.isNaN(ms)) throw new Error(`TEST_NOW="${want}" ist keine Zeit (z. B. 2026-12-31T23:58)`);
    process.env.TEST_CLOCK_OFFSET = String(ms);
  }
  return Number(process.env.TEST_CLOCK_OFFSET);
}

// Das echte Date einmal merken: lädt ein Unit-Test alles neu (vi.resetModules), käme der Abstand sonst ein zweites Mal dazu
const g = globalThis as { __realDate?: DateConstructor };
const Real = (g.__realDate ??= globalThis.Date);
const shift = offset();
const now = () => Real.now() + shift;

/** Wie Date, nur mit der Uhr der Tests: `new Date()` und `Date.now()` zeigen die vorgegebene Zeit, alles andere ist gleich */
function ShiftedDate(this: unknown, ...args: unknown[]): unknown {
  if (!new.target) return new Real(now()).toString();
  return Reflect.construct(Real, args.length ? args : [now()], new.target);
}
export const TestDate = Object.assign(ShiftedDate, { now, parse: Real.parse, UTC: Real.UTC }) as unknown as DateConstructor;
// Dieselbe Prototyp-Kette: Zeitstempel aus Dateien oder Kopien bleiben `instanceof Date`
Object.defineProperty(ShiftedDate, 'prototype', { value: Real.prototype });
