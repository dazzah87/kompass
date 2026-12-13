import { describe, expect, it } from 'vitest';
import { NOTHING_ON_AIR, STATIONS, nextStation, parseOnAir } from './home';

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

describe('Home: was läuft gerade', () => {
  const eins = STATIONS[1];
  it('„Interpret - Titel“ wird zerlegt', () => {
    expect(parseOnAir('Element of Crime - Delmenhorst', eins)).toEqual({ artist: 'Element of Crime', title: 'Delmenhorst' });
    expect(parseOnAir('  AC/DC  -  Thunderstruck ', eins)).toEqual({ artist: 'AC/DC', title: 'Thunderstruck' });
  });
  it('nur ein Bindestrich im Namen trennt nicht', () => {
    expect(parseOnAir('Jay-Z', eins)).toEqual({ artist: null, title: 'Jay-Z' });
  });
  it('Sendername, Werbung und Leeres heißen „nichts“', () => {
    for (const raw of ['', null, '   ', 'radioeins', 'RADIOEINS', 'Werbung']) expect(parseOnAir(raw, eins)).toEqual(NOTHING_ON_AIR);
  });
  it('Sendername als Interpret ⇒ nur der Titel (z. B. Name der Sendung)', () => {
    expect(parseOnAir('radioeins - Die Sonntagsfahrer', eins)).toEqual({ artist: null, title: 'Die Sonntagsfahrer' });
  });
});
