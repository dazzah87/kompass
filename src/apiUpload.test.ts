// Fotos hochladen am Wand-iPad: nach Ablauf des Eltern-Modus erst nach der PIN fragen (Code-Review 12.12.)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setPinAsker } from './lib/pinGate';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Foto hochladen', () => {
  it('„PIN nötig“ ⇒ fragt nach der PIN und lädt dann hoch, statt einen Fehler zu zeigen', async () => {
    vi.stubGlobal('location', { origin: 'http://kompass.test' });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Nur mit Eltern-PIN', pin: true }), { status: 403 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'm-1', name: 'Nutzer 1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const asker = vi.fn(async () => true);
    setPinAsker(asker);
    const { api } = await import('./api');
    const photo = new Blob(['x'], { type: 'image/jpeg' });
    await expect(api.uploadPhoto('m-1', photo)).resolves.toMatchObject({ id: 'm-1' });
    expect(asker).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[1]![0])).toBe('/api/members/m-1/photo');
  });
});
