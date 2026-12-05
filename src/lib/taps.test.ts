import { describe, expect, it } from 'vitest';
import { tapGuard } from './taps';

describe('tapGuard (Doppel-Tipp-Schutz)', () => {
  it('bis release: zweiter Tipp verschluckt, danach wieder frei; andere Schlüssel unabhängig', () => {
    const g = tapGuard();
    expect(g.take('110')).toBe(true);
    expect(g.take('110')).toBe(false);
    expect(g.take('112')).toBe(true);
    g.release('110');
    expect(g.take('110')).toBe(true);
  });
  it('mit Zeit: innerhalb der Sperre verschluckt, danach zählt der Tipp (bewusst wieder aufhaken)', () => {
    let t = 1000;
    const g = tapGuard(() => t);
    expect(g.take('karte', 700)).toBe(true);
    t += 300;
    expect(g.take('karte', 700)).toBe(false);
    t += 500;
    expect(g.take('karte', 700)).toBe(true);
  });
});
