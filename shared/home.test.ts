import { describe, expect, it } from 'vitest';
import { NOTHING_ON_AIR, STATIONS, nextStation, parseLiveText, parseNowPage, parseOnAir, stationById } from './home';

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

describe('„Läuft gerade“-Seite (rbb)', () => {
  it('Interpret und Titel, Sonderzeichen entschlüsselt, Tags und Leerraum weg', () => {
    expect(parseNowPage('<p class="artist">AC/DC &amp; Freunde</p>\n<p class="songtitle"> It&#39;s a <b>long</b>   way </p>')).toEqual({
      artist: 'AC/DC & Freunde',
      title: "It's a long way",
    });
    expect(parseNowPage('<p class="songtitle">Caf&eacute; &#x263A;</p>')).toEqual({ artist: null, title: 'Caf&eacute; ☺' });
  });
  it('leer, ohne Titel oder Unsinn ⇒ nichts', () => {
    expect(parseNowPage('')).toEqual(NOTHING_ON_AIR);
    expect(parseNowPage('<p class="artist">Band</p>')).toEqual(NOTHING_ON_AIR);
    expect(parseNowPage('<p class="songtitle"> </p>')).toEqual(NOTHING_ON_AIR);
    expect(parseNowPage('<p class="songtitle">&#0;&#1114112;</p>')).toEqual(NOTHING_ON_AIR);
  });
});

describe('rs2: Startseite statt Slogan', () => {
  const rs2 = stationById('rs2')!;
  it('Slogan im Stream zählt als „nichts“, auch mit Sendername davor', () => {
    expect(parseOnAir('Berlins beste Musik', rs2)).toEqual(NOTHING_ON_AIR);
    expect(parseOnAir('94,3 rs2 - Berlins beste Musik!', rs2)).toEqual(NOTHING_ON_AIR);
    expect(parseOnAir('Band - Lied', rs2)).toEqual({ artist: 'Band', title: 'Lied' });
  });
  it('Interpret und Titel hinter „Liveradio“, Skripte und Leerraum übersprungen', () => {
    const html = `<nav>Jetzt hören</nav><script>var a="Liveradio"</script><div class="player"><span>Liveradio</span>
      <p class="a">Purple Disco Machine &amp; MEEK</p>
      <p class="t">Test My Luck</p></div>`;
    expect(parseLiveText(html, { after: 'Liveradio' })).toEqual({ artist: 'Purple Disco Machine & MEEK', title: 'Test My Luck' });
  });
  it('fehlt das Wort oder folgt Unplausibles ⇒ nichts', () => {
    expect(parseLiveText('<p>Band</p><p>Lied</p>', { after: 'Liveradio' })).toEqual(NOTHING_ON_AIR);
    expect(parseLiveText('<b>Liveradio</b><b>Jetzt hören</b><b>Lied</b>', { after: 'Liveradio' })).toEqual(NOTHING_ON_AIR);
    expect(parseLiveText(`<b>Liveradio</b><b>${'x'.repeat(200)}</b><b>Lied</b>`, { after: 'Liveradio' })).toEqual(NOTHING_ON_AIR);
    expect(parseLiveText('<b>Liveradio</b><b>Band</b>', { after: 'Liveradio' })).toEqual(NOTHING_ON_AIR);
  });
  it('JAM FM: hinter „Titelsuche“ die erste Uhrzeit, dann Titel und Interpret', () => {
    const spot = { after: 'Titelsuche', time: true, titleFirst: true };
    const html = `<nav><a>Titelsuche</a><a>Gewinnspiele</a></nav><h2>Titelsuche</h2>
      <ul><li><a href="#"><span>21:24</span><span>Snowman</span><span>Sia</span></a></li>
      <li><span>21:20</span><span>Dirty Diana</span><span>Michael Jackson</span></li></ul>`;
    expect(parseLiveText(html, spot)).toEqual({ artist: 'Sia', title: 'Snowman' });
    expect(parseLiveText('<h2>Titelsuche</h2><p>Heute</p><p>Gestern</p>', spot)).toEqual(NOTHING_ON_AIR);
    expect(parseLiveText('<h2>Titelsuche</h2><p>21:24</p><p>Snowman</p><p>21:20</p>', spot)).toEqual(NOTHING_ON_AIR);
  });
});
