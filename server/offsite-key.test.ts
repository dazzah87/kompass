// Sicherung am zweiten Ort trägt den Schlüssel zu den Kalender-Zugangsdaten mit – sonst müsste nach einem Plattenschaden
// jedes Online-Konto neu verbunden werden (die Zugangsdaten in db.json sind damit verschlüsselt, server/secretBox.ts).
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { unpack } from './bundle.ts';
import { decrypt, offsiteBackup } from './offsite.ts';
import { seed } from './schema.ts';
import { keyText, secretKey } from './secretBox.ts';

const PW = 'richtig-langes-passwort';
const tmp = (p: string) => mkdtempSync(join(tmpdir(), `pk-${p}-`));
let target = '';
beforeEach(() => {
  target = tmp('ziel');
  process.env.BACKUP_DIR = target;
  process.env.BACKUP_PASSWORD = PW;
});
afterEach(() => {
  delete process.env.BACKUP_DIR;
  delete process.env.BACKUP_PASSWORD;
});

it('die verschlüsselte Tageskopie enthält den Schlüssel aus data/secret.key', async () => {
  const dir = tmp('data');
  writeFileSync(join(dir, 'db.json'), JSON.stringify(seed()));
  secretKey(dir); // legt den Schlüssel an, wie beim ersten verbundenen Konto
  const file = (await offsiteBackup(join(dir, 'db.json')))!;
  const bundle = unpack(decrypt(readFileSync(file), PW).toString('utf8'));
  expect(keyText(dir)).toBeTruthy();
  expect(bundle.key).toBe(keyText(dir));
});

it('Schlüssel der Zweitsicherung teilt sich die scrypt-Grenze mit den Logins (zählt als laufende Berechnung)', async () => {
  const { encrypt } = await import('./offsite.ts');
  const { hashQueue } = await import('./passwords.ts');
  const before = hashQueue().running;
  const job = encrypt(Buffer.from('x'), 'ein-langes-passwort');
  expect(hashQueue().running).toBe(before + 1);
  await job;
  expect(hashQueue().running).toBe(before);
});
