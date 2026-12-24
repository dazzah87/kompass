// Gegenproben zu eslint.config.js: Safari 16.4 (zu Neues fällt auf, Erlaubtes nicht) und vergessene Fehlerbehandlung.
// Code-Proben brauchen den Pfad einer echten Datei: die Prüfung mit Typen kennt nur Dateien aus tsconfig.json (der Inhalt wird ersetzt).
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const eslint = new ESLint();
const lint = async (text: string, filePath: string) => (await eslint.lintText(text, { filePath }))[0]!.messages.map((m) => m.ruleId);

// Die erste Code-Probe lädt die Typen des ganzen Projekts. Neben den anderen Tests dauert das in GitHub über 15 s,
// daher einmal vorab mit eigener Frist – die Proben selbst sind danach schnell.
beforeAll(async () => {
  await lint('export {};\n', 'src/lib/clock.ts');
}, 90_000);

describe('Safari-16.4-Prüfung', () => {
  it('CSS: unbekannte neue Eigenschaft fällt auf', async () => {
    expect(await lint('.a {\n  field-sizing: content;\n}\n', 'src/styles/probe.css')).toEqual(['css/use-baseline']);
  });
  it('CSS: Erlaubtes mit Begründung geht durch', async () => {
    expect(await lint('.a {\n  color: color-mix(in srgb, red, blue);\n  scrollbar-width: none;\n}\n', 'src/styles/probe.css')).toEqual([]);
  });
  it('Browser-Code: Schnittstelle, die Safari 16.4 fehlt, fällt auf', async () => {
    expect(await lint('export const s = requestIdleCallback(() => {});\n', 'src/lib/clock.ts')).toEqual(['compat/compat']);
  });
  it('Server-Code wird daran nicht gemessen', async () => {
    expect(await lint('export const s = requestIdleCallback(() => {});\n', 'server/bus.ts')).toEqual([]);
  });
});

describe('Vergessene Fehlerbehandlung', () => {
  const rule = '@typescript-eslint/no-floating-promises';
  it.each(['src/lib/clock.ts', 'server/bus.ts', 'shared/app.ts'])('Promise ohne Fehlerbehandlung fällt auf: %s', async (file) => {
    expect(await lint("fetch('/x').finally(() => {});\n", file)).toEqual([rule]);
  });
  it('mit .catch oder bewusstem void geht es durch', async () => {
    expect(await lint("fetch('/x').catch(() => {});\nvoid fetch('/x');\n", 'src/lib/clock.ts')).toEqual([]);
  });
});
