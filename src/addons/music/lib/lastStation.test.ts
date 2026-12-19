import { describe, expect, it, vi } from 'vitest';
import { STATIONS } from '../../../../shared/addons/music/home';
import { lastStation, rememberStation } from './lastStation';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('zuletzt gehörter Sender', () => {
  it('merkt sich den Sender und gibt ihn zurück', () => {
    const s = mem();
    rememberStation(STATIONS[1]!.id, s);
    expect(lastStation(s)?.id).toBe(STATIONS[1]!.id);
  });
  it('nichts gemerkt oder unbekannter Sender: nichts', () => {
    const s = mem();
    expect(lastStation(s)).toBeUndefined();
    s.setItem('pk.lastStation', 'gibt-es-nicht');
    expect(lastStation(s)).toBeUndefined();
  });
  it('Speicher gesperrt: kein Absturz', () => {
    const broken = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
    };
    expect(() => rememberStation(STATIONS[0]!.id, broken)).not.toThrow();
    expect(lastStation(broken)).toBeUndefined();
  });
  it('ohne Speicher (kein Browser): nichts gemerkt, kein Absturz', () => {
    expect(lastStation(null)).toBeUndefined();
    expect(() => rememberStation(STATIONS[0]!.id, null)).not.toThrow();
    vi.stubGlobal('localStorage', undefined); // neuere Node-Versionen bringen selbst eins mit
    expect(lastStation()).toBeUndefined();
    vi.unstubAllGlobals();
  });
});
