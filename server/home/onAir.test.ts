import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOTHING_ON_AIR, stationById } from '../../shared/home.ts';
import { onAir, resetOnAir } from './onAir.ts';

const jam = stationById('jam')!;
afterEach(() => { resetOnAir(); vi.restoreAllMocks(); });

describe('Läuft gerade', () => {
  it('zerlegt den Titel und fragt innerhalb von 20 s nur einmal', async () => {
    const read = vi.fn(async () => 'Band - Lied');
    expect(await onAir(jam, read, 1000)).toEqual({ artist: 'Band', title: 'Lied' });
    expect(await onAir(jam, read, 15_000)).toEqual({ artist: 'Band', title: 'Lied' });
    expect(read).toHaveBeenCalledTimes(1);
    await onAir(jam, read, 21_001);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('Netzfehler ⇒ „nichts bekannt“, im Log höchstens einmal je Stunde', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const read = vi.fn(async () => { throw new Error('getaddrinfo ENOTFOUND'); });
    expect(await onAir(jam, read, 0)).toEqual(NOTHING_ON_AIR);
    expect(await onAir(jam, read, 30_000)).toEqual(NOTHING_ON_AIR);
    expect(read).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toContain('jam');
  });
});
