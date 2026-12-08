import { describe, expect, it } from 'vitest';
import { isParentWork, keepAliveDue, KEEPALIVE_EVERY_MS } from './parentKeepAlive';

/** Element-Ersatz: liegt in einem Feld und/oder einem Fenster (mit oder ohne Felder) */
const el = (where: { field?: boolean; window?: 'form' | 'plain' }) => ({
  closest: (sel: string) => {
    if (sel.startsWith('input')) return where.field ? {} : null;
    return where.window === 'form' && sel.includes(':has(input') ? {} : null; // „Fenster ohne Felder“ passt nicht auf :has(…)
  },
});

describe('Eltern-Modus beim Benutzen verlängern', () => {
  it('Tippen in ein Feld zählt – überall', () => {
    expect(isParentWork('key', el({ field: true }))).toBe(true);
    expect(isParentWork('pointer', el({ field: true }))).toBe(true);
  });
  it('Tippen in einem Formular-Fenster zählt, Tastendruck außerhalb eines Felds nicht', () => {
    expect(isParentWork('pointer', el({ window: 'form' }))).toBe(true);
    expect(isParentWork('key', el({ window: 'form' }))).toBe(false);
  });
  it('Tafel, „Mein Tag“ und Fenster ohne Felder (Belohnungen, Termin ansehen) zählen nicht', () => {
    expect(isParentWork('pointer', el({}))).toBe(false);
    expect(isParentWork('pointer', el({ window: 'plain' }))).toBe(false);
    expect(isParentWork('pointer', null)).toBe(false);
  });
  it('nur solange entsperrt, höchstens alle 15 s', () => {
    const now = 1_000_000;
    expect(keepAliveDue(now, 0, now + 60_000)).toBe(true);
    expect(keepAliveDue(now, now - KEEPALIVE_EVERY_MS + 1, now + 60_000)).toBe(false);
    expect(keepAliveDue(now, now - KEEPALIVE_EVERY_MS, now + 60_000)).toBe(true);
    expect(keepAliveDue(now, 0, now)).toBe(false); // abgelaufen ⇒ nicht wieder öffnen
  });
});
