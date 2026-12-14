import { describe, expect, it } from 'vitest';
import { appText, deviceExtras, deviceLabel, deviceState, localBackupStale } from './systemStatus';
import { appTag, fromTag } from './version';

const server = { version: '0.3.0', commit: '7a15a02', date: '2026-12-08T07:00:00Z' };

describe('Zustand: Version je Gerät', () => {
  it('Stand hin und zurück', () => {
    expect(appTag({ version: '0.3.0', commit: '7a15a02', date: null })).toBe('0.3.0+7a15a02');
    expect(appTag({ version: '0.3.0', commit: null, date: null })).toBe('0.3.0');
    expect(fromTag('0.3.0+7a15a02')).toEqual({ version: '0.3.0', commit: '7a15a02', date: null });
    expect(fromTag('0.3.0')).toEqual({ version: '0.3.0', commit: null, date: null });
  });

  it('gleicher Stand = ok, anderer Commit oder Version = veraltet, nichts gemeldet = unbekannt', () => {
    expect(deviceState('0.3.0+7a15a02', server)).toBe('ok');
    expect(deviceState('0.3.0+1111111', server)).toBe('old');
    expect(deviceState('0.2.0+7a15a02', server)).toBe('old');
    expect(deviceState('0.3.0', server)).toBe('ok'); // ohne Git (Docker) zählt nur die Version
    expect(deviceState(null, server)).toBe('unknown');
    expect(deviceState('0.3.0+7a15a02', undefined)).toBe('unknown'); // Server noch nicht geladen
  });

  it('Text und Bezeichnung', () => {
    expect(appText('0.3.0+1111111', 'old')).toBe('Version 0.3 (1111111) – veraltet, am Gerät neu laden');
    expect(appText('0.3.0+7a15a02', 'ok')).toBe('Version 0.3 (7a15a02)');
    expect(appText(null, 'unknown')).toMatch(/noch nicht gemeldet/);
    expect(deviceLabel({ role: 'display', device: 'iPad' })).toBe('Wand-iPad');
    expect(deviceLabel({ role: 'member', device: 'iPhone' })).toBe('iPhone');
    expect(deviceLabel({ role: 'admin', device: null })).toBe('Gerät');
  });

  it('tägliche Sicherung: älter als 2 Tage oder keine ⇒ Warnung', () => {
    const now = Date.parse('2026-12-08T08:00:00Z');
    expect(localBackupStale('2026-12-08T03:00:00Z', now)).toBe(false);
    expect(localBackupStale('2026-12-05T03:00:00Z', now)).toBe(true);
    expect(localBackupStale(null, now)).toBe(true);
  });
});

describe('Zustand: als App und Erinnerungen je Gerät', () => {
  it('nennt, was bekannt ist, und lässt Unbekanntes weg', () => {
    expect(deviceExtras({ installed: true, push: true })).toBe('als App · Erinnerungen an');
    expect(deviceExtras({ installed: false, push: false })).toBe('im Browser');
    expect(deviceExtras({ installed: null, push: true })).toBe('Erinnerungen an');
    expect(deviceExtras({ installed: null, push: false })).toBe('');
  });
});
