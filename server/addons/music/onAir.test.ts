import { afterEach, describe, expect, it, vi } from 'vitest';

const request = vi.fn();
vi.mock('../../net.ts', async (orig) => ({
  ...(await orig<typeof import('../../net.ts')>()),
  request: (...a: unknown[]) => request(...a),
}));
import { NOTHING_ON_AIR, stationById } from '../../../shared/addons/music/home.ts';
import { onAir, readPage, resetOnAir } from './onAir.ts';

const info = stationById('info')!; // Sender ohne eigene Titelseite
const eins = stationById('eins')!;
afterEach(() => {
  resetOnAir();
  vi.restoreAllMocks();
});

describe('Läuft gerade', () => {
  it('zerlegt den Titel und fragt innerhalb von 20 s nur einmal', async () => {
    const read = vi.fn(async () => 'Band - Lied');
    expect(await onAir(info, read, 1000)).toEqual({ artist: 'Band', title: 'Lied' });
    expect(await onAir(info, read, 15_000)).toEqual({ artist: 'Band', title: 'Lied' });
    expect(read).toHaveBeenCalledTimes(1);
    await onAir(info, read, 21_001);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('Netzfehler ⇒ „nichts bekannt“, im Log höchstens einmal je Stunde', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const read = vi.fn(async () => {
      throw new Error('getaddrinfo ENOTFOUND');
    });
    expect(await onAir(info, read, 0)).toEqual(NOTHING_ON_AIR);
    expect(await onAir(info, read, 30_000)).toEqual(NOTHING_ON_AIR);
    expect(read).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toContain('info');
  });
  it('radioeins: Interpret und Titel von der Titelseite des Senders; leer oder Fehler ⇒ Angaben im Stream', async () => {
    const read = vi.fn(async () => 'radioeins - Die Sendung');
    const page = vi.fn(async () => '<p class="artist">The Mamas &amp; The Papas</p><p class="songtitle">Dream a little dream of me</p>');
    expect(await onAir(eins, read, 0, page)).toEqual({ artist: 'The Mamas & The Papas', title: 'Dream a little dream of me' });
    expect(page).toHaveBeenCalledWith('https://www.radioeins.de/include/rad/nowonair/now_on_air.html');
    expect(read).not.toHaveBeenCalled();
    resetOnAir();
    expect(await onAir(eins, read, 0, async () => '')).toEqual({ artist: null, title: 'Die Sendung' });
    resetOnAir();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(
      await onAir(eins, read, 0, async () => {
        throw new Error('weg');
      }),
    ).toEqual({ artist: null, title: 'Die Sendung' });
  });
  it('Sender ohne Titelseite fragen nur den Stream', async () => {
    const page = vi.fn(async () => '');
    await onAir(info, async () => 'Band - Lied', 0, page);
    expect(page).not.toHaveBeenCalled();
  });
  it('Titelseite: folgt Weiterleitungen, umgeht Zwischenspeicher; kein 200 ⇒ Fehler mit Status', async () => {
    request.mockReset();
    request.mockImplementation(async (u: URL) =>
      u.pathname === '/alt' ? { status: 301, location: '/neu', body: '' } : { status: 200, body: '<p class="songtitle">Lied</p>' },
    );
    expect(await readPage('https://sender.example/alt', 1_000_000)).toContain('Lied');
    expect(request.mock.calls.map((c) => String(c[0]))).toEqual(['https://sender.example/alt?_=100', 'https://sender.example/neu']);
    request.mockResolvedValue({ status: 404, body: '' });
    await expect(readPage('https://sender.example/weg')).rejects.toThrow('Status 404');
  });
  it('rs2: Lied von der Startseite; steht dort nichts, bleibt der Slogan aus dem Stream weg', async () => {
    const rs2 = stationById('rs2')!;
    const read = vi.fn(async () => 'Berlins beste Musik');
    const page = vi.fn(async () => '<span>Liveradio</span><p>Band</p><p>Lied</p>');
    expect(await onAir(rs2, read, 0, page)).toEqual({ artist: 'Band', title: 'Lied' });
    expect(page).toHaveBeenCalledWith('https://www.rs2.de/');
    resetOnAir();
    expect(await onAir(rs2, read, 0, async () => '<p>umgebaut</p>')).toEqual(NOTHING_ON_AIR);
  });
  it('JAM FM: „JAM FM Berlin“ im Stream ist kein Titel – der Leser liest weiter bis zum Lied', async () => {
    const jam = stationById('jam')!;
    const read = vi.fn(
      async (_url: string, skip: (t: string) => boolean) => ['JAM FM Berlin', 'Ashe - Stop The Wedding!'].find((t) => !skip(t)) ?? null,
    );
    expect(await onAir(jam, read, 0)).toEqual({ artist: 'Ashe', title: 'Stop The Wedding!' });
  });
});
