import { describe, expect, it } from 'vitest';
import { CHECK_GRACE_MS, deliveryProblems, holidayProblem, HOLIDAY_STALE_MS, PUSH_GRACE_COUNT, PUSH_GRACE_MS } from './health.ts';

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
    const [p] = deliveryProblems({ ...base, checkError: { since: ago(CHECK_GRACE_MS), message: 'fetch failed', kind: 'network' } }, now);
    expect(p).toMatchObject({ id: 'check', action: 'info', title: 'Erinnerungen werden gerade nicht geprüft' });
    expect(p!.detail).toMatch(/Server nicht erreichbar/);
  });
  it('Gerät bekommt nichts zugestellt ⇒ Hinweis mit Gerät, Login und Abhilfe', () => {
    const [p] = deliveryProblems(
      {
        ...base,
        failing: [
          {
            device: 'iPhone',
            owner: 'Nutzer 1',
            since: ago(60_000),
            lastAt: ago(60_000),
            reason: 'Push-Dienst antwortet 403',
            kind: 'rejected',
            count: 1,
          },
        ],
      },
      now,
    );
    expect(p).toMatchObject({ action: 'account', title: 'Erinnerungen kommen auf „iPhone“ (Nutzer 1) nicht an' });
    // ohne Statuscode, Abhilfe am betroffenen Gerät, Datum wie in den Listen („8. Dez., 13:59“)
    expect(p!.detail).toMatch(
      /^Seit \d{1,2}\. [A-Z][a-zä]{2}\.?, \d\d:\d\d\. Der Push-Dienst nimmt für dieses Gerät nichts mehr an\. Abhilfe am „iPhone“ selbst: Einstellungen → Konto/,
    );
    expect(p!.detail).not.toMatch(/403/);
    // Netzfehler in Alltagssprache (nach der Schonfrist)
    const net = {
      device: 'iPad',
      owner: 'Nutzer 2',
      since: ago(PUSH_GRACE_MS),
      lastAt: ago(0),
      reason: 'fetch failed',
      kind: 'unreachable' as const,
      count: PUSH_GRACE_COUNT,
    };
    expect(deliveryProblems({ ...base, failing: [net] }, now)[0]!.detail).toMatch(/Push-Dienst ist nicht erreichbar/);
  });
  it('Netz oder Dienst kurz gestört (z. B. DSL nachts weg) ⇒ noch kein Fehlalarm', () => {
    const net = {
      device: 'iPad',
      owner: 'Nutzer 2',
      since: ago(PUSH_GRACE_MS),
      lastAt: ago(0),
      reason: 'fetch failed',
      kind: 'unreachable' as const,
      count: PUSH_GRACE_COUNT,
    };
    // ein einzelner Fehlversuch, auch wenn er Stunden her ist
    expect(deliveryProblems({ ...base, failing: [{ ...net, since: ago(8 * PUSH_GRACE_MS), count: 1 }] }, now)).toEqual([]);
    // viele Versuche, aber erst seit Kurzem
    expect(deliveryProblems({ ...base, failing: [{ ...net, since: ago(PUSH_GRACE_MS - 1000), count: 10 }] }, now)).toEqual([]);
    // ein Aussetzer (3 Versuche derselben Erinnerung) vor Stunden: kein Hinweis, auch wenn seither nichts mehr gesendet wurde
    expect(
      deliveryProblems(
        { ...base, failing: [{ ...net, since: ago(3 * PUSH_GRACE_MS), lastAt: ago(3 * PUSH_GRACE_MS - 75_000), count: 3 }] },
        now,
      ),
    ).toEqual([]);
    // Dienst lehnt ab: sofort
    expect(
      deliveryProblems(
        { ...base, failing: [{ ...net, kind: 'rejected', reason: 'Push-Dienst antwortet 403', since: ago(1), count: 1 }] },
        now,
      ),
    ).toHaveLength(1);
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
    expect(holidayProblem({ schoolMissing: false, error: 'HTTP 500', fetchedAt: ago(HOLIDAY_STALE_MS) }, now)?.title).toMatch(
      /nicht aktualisiert/,
    );
    expect(holidayProblem(undefined, now)).toBeNull();
  });
});
