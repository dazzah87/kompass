import { describe, expect, it } from 'vitest';
import { appText, deviceExtras, deviceLabel, deviceState, groupState, localBackupStale, usageText } from './systemStatus';
import type { FeatureUsage } from '../../shared/featureUse';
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
    expect(deviceState('0.3.0', server)).toBe('ok'); // ohne Git zählt nur die Version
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

describe('Zustand: Nutzung der Bereiche', () => {
  const u = (p: Partial<FeatureUsage>): FeatureUsage => ({
    feature: 'school',
    on: true,
    lastUsed: null,
    hiddenOn: null,
    inUse: false,
    ...p,
  });
  const today = '2026-12-14';
  it('zuletzt benutzt und Tage bis zum Ausblenden; Messing in der letzten Woche', () => {
    expect(usageText(u({ lastUsed: today }), today)).toEqual({
      state: 'ok',
      text: 'Zuletzt benutzt: heute · ohne Benutzung in 28 Tagen ausgeblendet',
    });
    expect(usageText(u({ lastUsed: '2026-12-13' }), today).text).toBe('Zuletzt benutzt: gestern · ohne Benutzung in 27 Tagen ausgeblendet');
    expect(usageText(u({ lastUsed: '2026-11-24' }), today)).toEqual({
      state: 'ok',
      text: 'Zuletzt benutzt: vor 20 Tagen · ohne Benutzung in 8 Tagen ausgeblendet',
    });
    expect(usageText(u({ lastUsed: '2026-11-23' }), today).state).toBe('old');
    expect(usageText(u({ lastUsed: '2026-11-17' }), today).text).toMatch(/ohne Benutzung morgen ausgeblendet$/);
    expect(usageText(u({ lastUsed: '2026-11-01' }), today).text).toMatch(/wird jetzt ausgeblendet$/);
  });
  it('aus, in Gebrauch, noch nie benutzt', () => {
    expect(usageText(u({ on: false, hiddenOn: '2026-12-03' }), today)).toEqual({
      state: 'unknown',
      text: 'Aus – am 3.12. von Kompass ausgeblendet (vier Wochen nicht benutzt)',
    });
    expect(usageText(u({ on: false }), today).text).toBe('Aus');
    expect(usageText(u({ inUse: true, lastUsed: '2026-11-01' }), today).state).toBe('ok');
    expect(usageText(u({}), today).text).toMatch(/^Noch nicht benutzt/);
  });
});

describe('Zustand: Kopfzeile einer Gruppe', () => {
  it('nennt zuerst Hinweise, dann Offenes, sonst alles gut', () => {
    expect(groupState(['ok', 'old', 'unknown'])).toEqual({ state: 'old', text: '1 Hinweis' });
    expect(groupState(['old', 'old']).text).toBe('2 Hinweise');
    expect(groupState(['ok', 'unknown'])).toEqual({ state: 'unknown', text: 'Keine Probleme, 1 noch offen' });
    expect(groupState(['ok', 'ok'])).toEqual({ state: 'ok', text: 'Alles in Ordnung' });
  });
});
