import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../shared/types';
import { pack, unpack } from './bundle';
import { KEY_FILE, keyText, seal, sealAccounts, secretKey, unseal, unsealAccounts } from './secretBox';
import { flush, getDb, initStore } from './store';
import { restoreBackup } from './restore';

const tmp = () => mkdtempSync(join(tmpdir(), 'kompass-secret-'));
const acc = (secret: SyncAccountPrivate['secret']): SyncAccountPrivate => ({
  id: 'a1',
  memberId: null,
  provider: 'caldav',
  email: 'nutzer1@example.org',
  calendars: [],
  defaultCalendarId: null,
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  secret,
});

describe('Zugangsdaten verschlüsselt (E11)', () => {
  it('Schlüssel wird einmal angelegt (nur für den Besitzer), danach wiederverwendet', () => {
    const dir = tmp();
    const k = secretKey(dir);
    expect(k).toHaveLength(32);
    expect(statSync(join(dir, KEY_FILE)).mode & 0o777).toBe(0o600);
    expect(secretKey(dir).equals(k)).toBe(true);
  });

  it('verschlüsselt und entschlüsselt; fremder Schlüssel ⇒ leer (Konto neu verbinden) statt Absturz; Klartext von früher bleibt', () => {
    const k = secretKey(tmp());
    const sealed = seal({ password: 'geheim-1234' }, k);
    expect(sealed).toMatch(/^v1:/);
    expect(sealed).not.toContain('geheim');
    expect(unseal(sealed, k)).toEqual({ password: 'geheim-1234' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(unseal(sealed, secretKey(tmp()))).toEqual({});
    warn.mockRestore();
    expect(unseal({ accessToken: 'alt' }, k)).toEqual({ accessToken: 'alt' });
  });

  it('db.json und Tagessicherung enthalten keine Zugangsdaten im Klartext; nach Neustart wieder da', () => {
    const dir = tmp();
    initStore(dir);
    getDb().accounts.push(acc({ password: 'app-passwort-xyz' }));
    flush();
    const text = readFileSync(join(dir, 'db.json'), 'utf8');
    expect(text).not.toContain('app-passwort-xyz');
    expect(sealAccounts({ accounts: [acc({ password: 'p' })] }, secretKey(dir)).accounts[0]!.secret).toMatch(/^v1:/);
    initStore(dir);
    expect(getDb().accounts[0]!.secret).toEqual({ password: 'app-passwort-xyz' });
  });

  it('alte db.json mit Klartext wird beim Start übernommen und danach verschlüsselt gespeichert', () => {
    const dir = tmp();
    initStore(dir);
    const raw = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'));
    raw.accounts = [acc({ password: 'klartext-alt' })];
    writeFileSync(join(dir, 'db.json'), JSON.stringify(raw));
    initStore(dir);
    expect(getDb().accounts[0]!.secret).toEqual({ password: 'klartext-alt' });
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).not.toContain('klartext-alt');
  });

  it('falscher Schlüssel: Zugangsdaten bleiben verschlüsselt erhalten (nicht mit {} überschrieben); neu verbinden ersetzt sie', () => {
    const k = secretKey(tmp());
    const sealed = seal({ password: 'bleibt' }, k);
    const db = { accounts: [{ ...acc({}), secret: sealed as unknown as SyncAccountPrivate['secret'] }] };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    unsealAccounts(db, secretKey(tmp()));
    warn.mockRestore();
    expect(db.accounts[0]!.secret).toEqual({});
    expect(sealAccounts(db, secretKey(tmp())).accounts[0]!.secret).toBe(sealed); // unverändert zurückgeschrieben
    expect(unseal(sealAccounts(db, k).accounts[0]!.secret, k)).toEqual({ password: 'bleibt' });
    db.accounts[0]!.secret = { password: 'neu verbunden' };
    expect(unseal(sealAccounts(db, k).accounts[0]!.secret, k)).toEqual({ password: 'neu verbunden' });
  });

  it('beschädigter Schlüssel: Start verweigert, statt einen neuen anzulegen und die Zugänge still zu verlieren', () => {
    const old = tmp();
    initStore(old);
    const dir = tmp(); // „Neustart“: db.json vorhanden, Schlüssel kaputt
    writeFileSync(join(dir, 'db.json'), readFileSync(join(old, 'db.json')));
    writeFileSync(join(dir, KEY_FILE), 'kaputt');
    expect(() => initStore(dir)).toThrow(/beschädigt/);
    expect(readFileSync(join(dir, KEY_FILE), 'utf8')).toBe('kaputt');
  });

  it('Sicherung am zweiten Ort nimmt den Schlüssel mit; Zurückspielen auf neuem Rechner behält die Zugänge', () => {
    const from = tmp();
    initStore(from);
    getDb().accounts.push(acc({ password: 'mitnehmen' }));
    flush();
    const bundle = pack(readFileSync(join(from, 'db.json'), 'utf8'), join(from, 'photos'), keyText(from));
    expect(unpack(bundle).key).toBe(keyText(from));
    const file = join(tmp(), 'sicherung.json');
    writeFileSync(file, bundle);
    const to = tmp();
    initStore(to); // neuer Rechner mit eigenem Schlüssel
    const own = keyText(to);
    restoreBackup(file, to);
    expect(readdirSync(to).filter((n) => n.startsWith(`${KEY_FILE}.vor-wiederherstellung-`))).toHaveLength(1); // alter Schlüssel beiseitegelegt
    expect(keyText(to)).toBe(keyText(from));
    expect(own).not.toBe(keyText(to));
    initStore(to);
    expect(getDb().accounts[0]!.secret).toEqual({ password: 'mitnehmen' });
  });
});
