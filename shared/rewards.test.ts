import { describe, expect, it } from 'vitest';
import { mayUndo, parseReward, REWARD_PRESETS, spendable, UNDO_MS } from './rewards';

describe('Belohnungen', () => {
  it('Eingabe: Name, Symbol, ganze Sterne 1–2000; Teil-Änderung behält den Rest', () => {
    expect(parseReward({ title: ' Eis ', icon: '🍦', cost: 20 })).toEqual({ title: 'Eis', icon: '🍦', cost: 20 });
    expect(parseReward({ title: '', cost: 5 })).toMatch(/Namen/);
    expect(parseReward({ title: 'X', cost: 0 })).toMatch(/Preis/);
    expect(parseReward({ title: 'X', cost: 2.5 })).toMatch(/Preis/);
    expect(parseReward({ title: 'X', cost: '5' })).toMatch(/Preis/);
    expect(parseReward({ title: 'X', cost: 3 })).toMatchObject({ icon: '🎁' });
    const prev = { id: 'r', title: 'Eis', icon: '🍦', cost: 20 };
    expect(parseReward({ cost: 25 }, prev)).toEqual({ title: 'Eis', icon: '🍦', cost: 25 });
  });
  it('Vorgaben sind gültig und aufsteigend', () => {
    for (const p of REWARD_PRESETS) expect(parseReward(p)).toEqual(p);
    const costs = REWARD_PRESETS.map((p) => p.cost);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });
  it('Vorgaben ohne Bildschirmzeit und ohne kürzeren Schlaf (Leitlinie: Medien nicht als Belohnung)', () => {
    const all = REWARD_PRESETS.map((p) => `${p.icon} ${p.title}`).join(' ');
    expect(all).not.toMatch(/Spielzeit|Tablet|Handy|Fernseh|Zocken|🎮|📱|aufbleiben/i);
  });
  it('einlösbar = gesammelt minus eingelöst (nie unter 0), je Kind', () => {
    const log = [
      { memberId: 'a', cost: 20 },
      { memberId: 'a', cost: 15 },
      { memberId: 'b', cost: 50 },
    ];
    expect(spendable(100, log, 'a')).toBe(65);
    expect(spendable(30, log, 'b')).toBe(0);
  });
  it('zurücknehmen: Eltern immer, Wand-iPad nur kurz danach und solange nicht erfüllt', () => {
    const now = Date.parse('2026-12-05T12:00:00Z');
    const fresh = { at: new Date(now - 60_000).toISOString(), doneAt: null };
    expect(mayUndo(fresh, false, now)).toBe(true);
    expect(mayUndo({ ...fresh, at: new Date(now - UNDO_MS - 1).toISOString() }, false, now)).toBe(false);
    expect(mayUndo({ ...fresh, doneAt: '2026-12-05T11:59:30Z' }, false, now)).toBe(false);
    expect(mayUndo({ at: '2020-01-01T00:00:00Z', doneAt: 'x' }, true, now)).toBe(true);
  });
});
