import { describe, expect, it } from 'vitest';
import { CHECK_GRACE_MS, deliveryProblems, holidayProblem, HOLIDAY_STALE_MS } from './health.ts';

const now = Date.parse('2026-12-08T20:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const base = { sleepMinutes: null, pause: null, devices: 1 };

describe('deliveryProblems', () => {
  it('alles gut ⇒ kein Hinweis', () => {
    expect(deliveryProblems(undefined, now)).toEqual([]);
    expect(deliveryProblems({ ...base, failing: [], checkError: null }, now)).toEqual([]);
  });
  it('Prüfung scheitert erst kurz ⇒ noch kein Hinweis, nach 5 Min. schon', () => {
    expect(deliveryProblems({ ...base, checkError: { since: ago(CHECK_GRACE_MS - 1000), message: 'x' } }, now)).toEqual([]);
    const [p] = deliveryProblems({ ...base, checkError: { since: ago(CHECK_GRACE_MS), message: 'fetch failed' } }, now);
    expect(p).toMatchObject({ id: 'check', action: 'info', title: 'Erinnerungen werden gerade nicht geprüft' });
    expect(p!.detail).toMatch(/Server nicht erreichbar/);
  });
  it('Gerät bekommt nichts zugestellt ⇒ Hinweis mit Gerät, Login und Abhilfe', () => {
    const [p] = deliveryProblems({ ...base, failing: [{ device: 'iPhone', owner: 'Nutzer 1', since: ago(60_000), reason: 'Push-Dienst antwortet 403' }] }, now);
    expect(p).toMatchObject({ action: 'info', title: 'Erinnerungen kommen auf „iPhone“ (Nutzer 1) nicht an' });
    expect(p!.detail).toMatch(/Push-Dienst antwortet 403\. Am Gerät unter Einstellungen → Konto/);
    // Netzfehler in Alltagssprache
    expect(deliveryProblems({ ...base, failing: [{ device: 'iPad', owner: 'Nutzer 2', since: ago(1), reason: 'fetch failed' }] }, now)[0]!.detail).toMatch(/Server nicht erreichbar/);
  });
});

describe('holidayProblem', () => {
  it('Schulferien fehlen ⇒ Hinweis, warum das zählt', () => {
    const p = holidayProblem({ schoolMissing: true, error: 'getaddrinfo ENOTFOUND', fetchedAt: null }, now);
    expect(p).toMatchObject({ id: 'holidays', action: 'look', title: 'Schulferien fehlen' });
    expect(p!.detail).toMatch(/an Schultagen/);
  });
  it('alter Stand nur bei Fehler und nach einer Woche', () => {
    expect(holidayProblem({ schoolMissing: false, error: null, fetchedAt: ago(30 * 86_400_000) }, now)).toBeNull();
    expect(holidayProblem({ schoolMissing: false, error: 'HTTP 500', fetchedAt: ago(HOLIDAY_STALE_MS - 1000) }, now)).toBeNull();
    expect(holidayProblem({ schoolMissing: false, error: 'HTTP 500', fetchedAt: ago(HOLIDAY_STALE_MS) }, now)?.title).toMatch(/nicht aktualisiert/);
    expect(holidayProblem(undefined, now)).toBeNull();
  });
});
