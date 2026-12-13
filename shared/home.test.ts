import { describe, expect, it } from 'vitest';
import { STATIONS, nextStation } from './home';

describe('Home: Sender', () => {
  it('nur https-Streams (sonst blockiert Safari sie auf der https-Seite)', () => {
    for (const s of STATIONS) expect(s.stream.startsWith('https://'), s.id).toBe(true);
  });
  it('„Weiter“ springt zum nächsten Sender, am Ende wieder zum ersten', () => {
    expect(nextStation('info').id).toBe('eins');
    expect(nextStation(STATIONS[STATIONS.length - 1]!.id).id).toBe(STATIONS[0]!.id);
    expect(nextStation(null).id).toBe(STATIONS[0]!.id);
  });
});
