import { describe, expect, it } from 'vitest';
import { isNetworkError } from './netError.ts';

describe('isNetworkError', () => {
  it('erkennt Netz weg, Zeitüberschreitung und Node-Netzfehler', () => {
    expect(isNetworkError(new TypeError('fetch failed'))).toBe(true);
    expect(isNetworkError(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe(true);
    expect(isNetworkError(Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }))).toBe(true);
  });
  it('Gegenprobe: Programmfehler bleiben Programmfehler', () => {
    expect(isNetworkError(new TypeError('x is not a function'))).toBe(false);
    expect(isNetworkError(Object.assign(new TypeError('Invalid URL'), { code: 'ERR_INVALID_URL' }))).toBe(false);
    expect(isNetworkError('fetch failed')).toBe(false);
  });
});
