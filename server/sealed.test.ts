import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { CalendarSourcePrivate, SyncAccountPrivate } from '../shared/types.ts';
import { seed, type Db } from './schema.ts';
import { sealDb, unsealDb } from './sealed.ts';

const key = randomBytes(32);
const TOKENS = ['geheim-konto', 'geheim-cookidoo', 'geheim-plex', 'https://example.org/geheimer-kalender.ics'];

function withSecrets(): Db {
  const db = seed();
  db.accounts.push({ id: 'a1', secret: { refreshToken: TOKENS[0] } } as unknown as SyncAccountPrivate);
  db.calendars.push({ id: 'c1', name: 'Link', url: TOKENS[3] } as unknown as CalendarSourcePrivate);
  db.cookidoo.link = { secret: { accessToken: TOKENS[1] }, email: 'nutzer1@example.org', connectedAt: '' };
  db.plex = { url: 'http://plex.local:32400', secret: { accessToken: TOKENS[2] }, connectedAt: '' };
  return db;
}

/** Jedes Feld „secret“ irgendwo in der Datei muss verschlüsselter Text sein – fängt auch einen vergessenen neuen Bereich */
function plainSecrets(v: unknown, path = ''): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => plainSecrets(x, `${path}[${i}]`));
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) =>
    k === 'secret' && typeof x !== 'string' ? [`${path}.${k}`] : plainSecrets(x, `${path}.${k}`),
  );
}

describe('Geheimnisse in db.json', () => {
  it('kein Geheimnis im Klartext auf der Platte', () => {
    const text = JSON.stringify(sealDb(withSecrets(), key));
    for (const t of TOKENS) expect(text).not.toContain(t);
    expect(plainSecrets(JSON.parse(text))).toEqual([]);
  });
  it('nach dem Laden wieder im Klartext im Speicher', () => {
    const db = JSON.parse(JSON.stringify(sealDb(withSecrets(), key))) as Db;
    unsealDb(db, key);
    expect(db.accounts[0]!.secret).toEqual({ refreshToken: TOKENS[0] });
    expect(db.calendars.at(-1)!.url).toBe(TOKENS[3]);
    expect(db.cookidoo.link!.secret).toEqual({ accessToken: TOKENS[1] });
    expect(db.plex!.secret).toEqual({ accessToken: TOKENS[2] });
  });
  it('Gegenprobe: ein nicht eingetragenes „secret“ fällt auf', () => {
    const db = { ...sealDb(withSecrets(), key), neu: { secret: { accessToken: 'x' } } };
    expect(plainSecrets(JSON.parse(JSON.stringify(db)))).toEqual(['.neu.secret']);
  });
});
