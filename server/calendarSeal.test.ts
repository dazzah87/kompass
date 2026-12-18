// Kalender-Links verschlüsselt in db.json (server/calendarSeal.ts)
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { CalendarSourcePrivate } from '../shared/types';
import { sealCalendars, unsealCalendars } from './calendarSeal';
import { checkBackupKey, keyText, secretKey } from './secretBox';
import { flush, getDb, initStore } from './store';

const tmp = () => mkdtempSync(join(tmpdir(), 'kompass-calseal-'));
const LINK = 'https://calendar.example.org/ical/nutzer1/private-geheim123/basic.ics';
const cal = (url: string) => ({ id: 'c9', name: 'Arbeit', url, memberIds: [], provider: 'ics' }) as unknown as CalendarSourcePrivate;

describe('Kalender-Links verschlüsselt', () => {
  it('db.json enthält den Link nicht im Klartext; nach Neustart ist er wieder da', () => {
    const dir = tmp();
    initStore(dir);
    getDb().calendars.push(cal(LINK));
    flush();
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).not.toContain('geheim123');
    initStore(dir);
    expect(getDb().calendars.find((c) => c.id === 'c9')!.url).toBe(LINK);
  });

  it('alte db.json mit Klartext-Link wird übernommen und danach verschlüsselt gespeichert', () => {
    const dir = tmp();
    initStore(dir);
    const raw = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'));
    raw.version = 67;
    raw.calendars = [cal(LINK)];
    writeFileSync(join(dir, 'db.json'), JSON.stringify(raw));
    initStore(dir);
    expect(getDb().calendars[0]!.url).toBe(LINK);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).not.toContain('geheim123');
  });

  it('fremder Schlüssel: verschlüsselter Link bleibt erhalten (nicht überschrieben) und zählt beim Zurückspielen mit', () => {
    const k = secretKey(tmp());
    const sealed = sealCalendars({ calendars: [cal(LINK)] }, k).calendars[0]!.url;
    expect(sealed).toMatch(/^v1:/);
    const db = { calendars: [cal(sealed)] };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    unsealCalendars(db, secretKey(tmp()));
    warn.mockRestore();
    expect(db.calendars[0]!.url).toBe(sealed);
    expect(sealCalendars(db, secretKey(tmp())).calendars[0]!.url).toBe(sealed); // unverändert zurückgeschrieben
    unsealCalendars(db, k);
    expect(db.calendars[0]!.url).toBe(LINK);
    const other = tmp();
    secretKey(other);
    expect(checkBackupKey(keyText(other)!, { calendars: [{ url: sealed }] })).toBe(1);
  });
});
