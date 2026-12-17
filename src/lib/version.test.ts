import { describe, expect, it } from 'vitest';
import { mismatch, versionLabel } from './version';

describe('versionLabel', () => {
  it('Version, Stand und Datum', () => {
    expect(versionLabel({ version: '0.1.0', commit: 'f225630', date: '2026-12-04T13:38:00+01:00' })).toBe(
      'Version 0.1 (f225630) vom 4.12.2026',
    );
    expect(versionLabel({ version: '0.1.0', commit: 'f225630', date: null })).toBe('Version 0.1 (f225630)');
    expect(versionLabel({ version: '0.1.0', commit: null, date: null })).toBe('Version 0.1');
    expect(versionLabel({ version: '0.1.2', commit: 'f225630', date: null })).toBe('Version 0.1.2 (f225630)');
  });
});

describe('mismatch', () => {
  const app = { version: '0.1.0', commit: 'aaaaaaa', date: null };
  it('meldet nur echte Unterschiede', () => {
    expect(mismatch(app, undefined)).toBe(false);
    expect(mismatch(app, { version: '0.1.0', commit: 'aaaaaaa' })).toBe(false);
    expect(mismatch(app, { version: '0.1.0', commit: null })).toBe(false); // Server ohne git (Docker)
    expect(mismatch(app, { version: '0.1.0', commit: 'bbbbbbb' })).toBe(true);
    expect(mismatch(app, { version: '0.2.0', commit: 'aaaaaaa' })).toBe(true);
  });
});
