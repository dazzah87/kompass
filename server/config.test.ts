import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TZ, resolveZone, today, validZone } from './config';

describe('Zeitzone des Haushalts', () => {
  it('nimmt TZ aus der Umgebung und stellt den Prozess darauf ein', () => {
    const env: NodeJS.ProcessEnv = { TZ: 'America/New_York' };
    expect(resolveZone(env)).toBe('America/New_York');
    expect(env.TZ).toBe('America/New_York');
  });

  it('ohne TZ: Europe/Berlin – auch der Prozess (date-fns, getDate) rechnet dann in Berlin', () => {
    const env: NodeJS.ProcessEnv = {};
    expect(resolveZone(env)).toBe(DEFAULT_TZ);
    expect(env.TZ).toBe(DEFAULT_TZ);
  });

  it('unbekannte Zone: Hinweis im Log und Rückfall auf Berlin statt Absturz bei jedem Datum', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(validZone('Mars/Olympus')).toBe(false);
    expect(resolveZone({ TZ: 'Mars/Olympus' })).toBe(DEFAULT_TZ);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('today() ist das Ortsdatum im Haushalt, nicht der UTC-Tag', () => {
    // 23:30 UTC am 6.12. = 00:30 am 7.12. in Berlin
    expect(today(Date.parse('2026-12-06T23:30:00Z'))).toBe('2026-12-07');
    expect(new Date(Date.parse('2026-12-06T23:30:00Z')).getDate()).toBe(7); // Prozess rechnet in derselben Zone
  });
});
