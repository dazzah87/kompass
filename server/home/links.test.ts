import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { flush, getDb, initStore, migrate, seed } from '../store';
import { DB_VERSION } from '../schema';
import { linkOf, setLink } from './links';

describe('Home: Verbindungen', () => {
  it('Tokens stehen nur verschlüsselt in db.json und sind nach dem Neustart wieder da', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kompass-home-'));
    initStore(dir);
    setLink('sonos', { secret: { accessToken: 'zugang-abc', refreshToken: 'erneuern-xyz', expiresAt: 1 }, connectedAt: '2026-12-12T20:00:00Z', householdId: 'h1' });
    flush();
    const text = readFileSync(join(dir, 'db.json'), 'utf8');
    expect(text).not.toContain('zugang-abc');
    expect(text).not.toContain('erneuern-xyz');
    expect((JSON.parse(text) as { home: { sonos: { secret: string } } }).home.sonos.secret).toMatch(/^v1:/);
    initStore(dir);
    expect(linkOf('sonos')).toMatchObject({ secret: { accessToken: 'zugang-abc', refreshToken: 'erneuern-xyz' }, householdId: 'h1' });
    expect(linkOf('homeconnect')).toBeNull();
    expect(getDb().settings.features.home).toBe(false);
  });

  it('v57 → 58: leere Verbindungen, Schalter aus', () => {
    const old = { ...seed(), version: 57 } as Record<string, unknown>;
    delete old.home;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.home).toEqual({ sonos: null, homeConnect: null });
    expect(db.settings.features.home).toBe(false);
  });
});
