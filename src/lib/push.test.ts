import { describe, expect, it } from 'vitest';
import { b64, fromB64, pushSupport, type PushEnv } from './push';

const env = (p: Partial<PushEnv> = {}): PushEnv => ({ secure: true, hasPush: true, ios: true, standalone: true, permission: 'default', ...p });

describe('pushSupport', () => {
  it('sagt, was zu tun ist', () => {
    expect(pushSupport(env())).toBe('ok');
    expect(pushSupport(env({ secure: false }))).toBe('insecure');
    expect(pushSupport(env({ standalone: false }))).toBe('install'); // iPhone in Safari
    expect(pushSupport(env({ ios: false, standalone: false }))).toBe('ok'); // Mac/Android im Browser
    expect(pushSupport(env({ hasPush: false }))).toBe('unsupported');
    expect(pushSupport(env({ permission: 'none' }))).toBe('unsupported');
    expect(pushSupport(env({ permission: 'denied' }))).toBe('denied');
  });
});

describe('base64url', () => {
  it('hin und zurueck, auch mit - und _', () => {
    const bytes = Uint8Array.from([0, 251, 255, 62, 63, 4, 1]);
    expect(b64(bytes)).toBe(Buffer.from(bytes).toString('base64url'));
    expect([...fromB64(b64(bytes))]).toEqual([...bytes]);
    expect([...fromB64(b64(bytes.buffer))]).toEqual([...bytes]);
    expect(b64(null)).toBe('');
  });
});
