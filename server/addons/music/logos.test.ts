import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stationById } from '../../../shared/addons/music/home.ts';
import { DATA_DIR } from '../../store.ts';
import { testApp } from '../../test-utils.ts';

const request = vi.fn();
vi.mock('../../net.ts', async (orig) => ({
  ...(await orig<typeof import('../../net.ts')>()),
  request: (...a: unknown[]) => request(...a),
}));
const { stationLogo } = await import('./logos.ts');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
const page = '<html><head><link rel="apple-touch-icon" href="/icon.png"></head></html>';

describe('Senderlogos', () => {
  beforeEach(() => {
    testApp();
    request.mockReset();
  });

  it('holt das Logo über die Startseite (mit Weiterleitung), speichert es und liefert danach aus dem Speicher', async () => {
    request.mockImplementation(async (u: URL) => {
      if (u.pathname === '/') return { status: 301, location: '/start', body: '' };
      if (u.pathname === '/start') return { status: 200, body: page };
      return { status: 200, body: '', data: PNG, type: 'image/png; charset=binary' };
    });
    const s = stationById('info')!;
    const logo = await stationLogo(s);
    expect(logo).toEqual({ data: PNG, type: 'image/png' });
    expect(String(request.mock.calls[2]![0])).toBe('https://www.inforadio.de/icon.png');
    expect(readdirSync(join(DATA_DIR, 'home-logos', '2'))).toContain('info.png');
    request.mockReset();
    expect(await stationLogo(s)).toEqual({ data: PNG, type: 'image/png' });
    expect(request).not.toHaveBeenCalled();
  });

  it('kein Bild, SVG oder zu groß ⇒ nichts; nächster Versuch erst am nächsten Tag', async () => {
    request.mockImplementation(async (u: URL) =>
      u.pathname === '/' ? { status: 200, body: page } : { status: 200, body: '', data: Buffer.from('<svg/>'), type: 'image/svg+xml' },
    );
    const s = stationById('eins')!;
    expect(await stationLogo(s)).toBeNull();
    const calls = request.mock.calls.length;
    expect(await stationLogo(s)).toBeNull();
    expect(request.mock.calls.length).toBe(calls);
    expect(existsSync(join(DATA_DIR, 'home-logos', 'eins.svg'))).toBe(false);
  });

  it('kleines App-Symbol ⇒ größeres PNG aus dem Manifest; kaputtes Manifest ⇒ doch das kleine', async () => {
    const withManifest = '<link rel="apple-touch-icon" href="/icon.png"><link rel="manifest" href="/app.webmanifest">';
    let manifest = JSON.stringify({ icons: [{ src: '/big.png', sizes: '512x512', type: 'image/png' }] });
    request.mockImplementation(async (u: URL) => {
      if (u.pathname === '/') return { status: 200, body: withManifest };
      if (u.pathname === '/app.webmanifest') return { status: 200, body: manifest };
      return { status: 200, body: '', data: PNG, type: 'image/png' };
    });
    expect(await stationLogo(stationById('info')!)).toEqual({ data: PNG, type: 'image/png' });
    expect(request.mock.calls.map((c) => (c[0] as URL).pathname)).toEqual(['/', '/app.webmanifest', '/big.png']);
    testApp();
    request.mockClear();
    manifest = '{kaputt';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await stationLogo(stationById('info')!)).toEqual({ data: PNG, type: 'image/png' });
    expect(request.mock.calls.map((c) => (c[0] as URL).pathname)).toEqual(['/', '/app.webmanifest', '/icon.png']);
  });

  it('Netzfehler und Weiterleitungsschleifen werden abgefangen', async () => {
    request.mockRejectedValueOnce(new Error('weg'));
    expect(await stationLogo(stationById('jam')!)).toBeNull();
    request.mockResolvedValue({ status: 302, location: '/wieder', body: '' });
    expect(await stationLogo(stationById('rs2')!)).toBeNull();
  });
});
