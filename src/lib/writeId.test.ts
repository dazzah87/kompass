import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../apiClient';
import { KEEP_MS, newWriteId, repeatable } from './writeId';

afterEach(() => vi.useRealTimers());

/** Nimmt die Schlüssel auf; `fail` lässt den nächsten Aufruf scheitern */
function setup() {
  const keys: string[] = [];
  const s = { fail: null as Error | null };
  const send = repeatable(async (writeId: string, title: string) => {
    keys.push(writeId);
    if (s.fail) throw s.fail;
    return title;
  });
  return { keys, s, send };
}

describe('Schlüssel gegen Doppelanlage', () => {
  it('passt zum Server und ist jedes Mal anders', () => {
    expect(newWriteId()).toMatch(/^[a-z0-9-]{16,64}$/i);
    expect(newWriteId()).not.toBe(newWriteId());
  });

  it.each([new TypeError('Load failed'), new ApiError(502, 'HTTP 502')])(
    'keine Antwort (%s) ⇒ dieselbe Eingabe schickt denselben Schlüssel',
    async (e) => {
      const { keys, s, send } = setup();
      s.fail = e;
      await expect(send('Milch')).rejects.toBe(e);
      await expect(send('Brot')).rejects.toBe(e);
      s.fail = null;
      await expect(send('Milch')).resolves.toBe('Milch');
      expect(keys[2]).toBe(keys[0]);
      expect(keys[1]).not.toBe(keys[0]);
      await send('Milch'); // danach bewusst noch einmal
      expect(keys[3]).not.toBe(keys[0]);
    },
  );

  it('abgelehnt (400) oder zwei gleiche gleichzeitig ⇒ eigene Schlüssel', async () => {
    const { keys, s, send } = setup();
    s.fail = new ApiError(400, 'nein');
    await expect(send('Milch')).rejects.toThrow('nein');
    s.fail = null;
    await Promise.all([send('Milch'), send('Milch')]);
    expect(new Set(keys).size).toBe(3);
  });

  it('nach einigen Minuten ist es ein neuer Wunsch', async () => {
    vi.useFakeTimers();
    const { keys, s, send } = setup();
    s.fail = new TypeError('Load failed');
    await expect(send('Eis')).rejects.toThrow();
    vi.advanceTimersByTime(KEEP_MS + 1);
    s.fail = null;
    await send('Eis');
    expect(keys[1]).not.toBe(keys[0]);
  });
});
