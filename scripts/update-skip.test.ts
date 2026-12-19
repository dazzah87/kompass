// npm run update: nichts Neues ⇒ nichts tun; Pakete unverändert ⇒ kein npm ci, nur neu bauen. Aufbau: scripts/updateFixture.ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { git, setupUpdate } from './updateFixture.ts';

let s: ReturnType<typeof setupUpdate>;
beforeEach(() => {
  s = setupUpdate();
});
const calls = () =>
  existsSync(join(s.root, 'npm-calls')) ? readFileSync(join(s.root, 'npm-calls'), 'utf8').split('\n').filter(Boolean) : [];
const ci = () => calls().filter((l) => l.startsWith('ci')).length;
const builds = () => calls().filter((l) => l.startsWith('run build:ui')).length;
const stand = () => readFileSync(join(s.work, 'node_modules', 'stand'), 'utf8').trim();
const dist = (text: string) => {
  mkdirSync(join(s.work, 'dist'), { recursive: true });
  writeFileSync(join(s.work, 'dist', 'index.html'), text);
};

describe('npm run update: nur tun, was nötig ist', () => {
  it('nichts Neues und Kompass läuft mit diesem Stand ⇒ nichts installieren, bauen oder neu starten', () => {
    s.publish();
    expect(s.update().code).toBe(0);
    dist('gebaut'); // der nachgestellte Bau legt keine Oberfläche an
    const before = calls().length;
    const r = s.update();
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('nichts zu tun');
    expect(r.out).not.toContain('Dienst neu starten');
    expect(calls()).toHaveLength(before);
  });

  it('--neu ⇒ trotzdem alles neu installieren, bauen und starten', () => {
    s.publish();
    expect(s.update().code).toBe(0);
    dist('gebaut');
    const r = s.update(undefined, undefined, undefined, {}, ['--neu']);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('Dienst neu starten');
    expect(ci()).toBe(2);
  });

  it('unbekannte Angabe ⇒ klare Meldung, nichts passiert', () => {
    const r = s.update(undefined, undefined, undefined, {}, ['--egal']);
    expect(r.code).toBe(1);
    expect(r.out).toContain('Unbekannte Angabe');
    expect(calls()).toHaveLength(0);
  });

  it('Kompass antwortet nicht ⇒ auch ohne neue Version neu bauen und starten', () => {
    s.publish();
    expect(s.update().code).toBe(0);
    dist('gebaut');
    writeFileSync(join(s.work, 'NO_START'), 'x');
    const r = s.update();
    expect(r.out).not.toContain('nichts zu tun');
    expect(r.out).toContain('Dienst neu starten');
  });

  it('neue Version mit gleichen Paketen ⇒ kein npm ci, nur neu bauen; Pakete bleiben', () => {
    s.publish();
    expect(s.update().code).toBe(0);
    const pakete = stand();
    s.publish(undefined, false);
    const r = s.update();
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('Pakete unverändert');
    expect(ci()).toBe(1);
    expect(builds()).toBe(2);
    expect(stand()).toBe(pakete);
  });

  it('erstes Update (noch kein fertiger Stand bekannt) ⇒ wie bisher mit npm ci', () => {
    s.publish(undefined, false);
    const r = s.update();
    expect(r.code, r.out).toBe(0);
    expect(ci()).toBe(1);
  });

  it('gleiche Pakete, neue Version baut nicht ⇒ zurück mit alter Oberfläche und denselben Paketen, ohne npm ci', () => {
    s.publish();
    expect(s.update().code).toBe(0);
    const before = git(s.work, 'rev-parse', 'HEAD');
    const pakete = stand();
    dist('alt');
    s.publish('BUILD_FAILS', false);
    const r = s.update();
    expect(r.code, r.out).toBe(2);
    expect(git(s.work, 'rev-parse', 'HEAD')).toBe(before);
    expect(r.out).toContain('Oberfläche der vorherigen Version wiederverwenden');
    expect(readFileSync(join(s.work, 'dist', 'index.html'), 'utf8')).toBe('alt');
    expect(ci()).toBe(1);
    expect(stand()).toBe(pakete);
    expect(readFileSync(join(s.work, '.update', 'fertig'), 'utf8').trim()).toBe(before);
  });

  it('neue Pakete ⇒ npm ci wie bisher', () => {
    s.publish();
    expect(s.update().code).toBe(0);
    s.publish();
    expect(s.update().code).toBe(0);
    expect(ci()).toBe(2);
  });
});
