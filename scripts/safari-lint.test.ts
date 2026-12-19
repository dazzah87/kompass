// Gegenprobe zur Safari-16.4-Prüfung in eslint.config.js: Zu Neues fällt auf, Erlaubtes nicht.
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
const lint = async (text: string, filePath: string) => (await eslint.lintText(text, { filePath }))[0]!.messages.map((m) => m.ruleId);

describe('Safari-16.4-Prüfung', () => {
  it('CSS: unbekannte neue Eigenschaft fällt auf', async () => {
    expect(await lint('.a {\n  field-sizing: content;\n}\n', 'src/styles/probe.css')).toEqual(['css/use-baseline']);
  });
  it('CSS: Erlaubtes mit Begründung geht durch', async () => {
    expect(await lint('.a {\n  color: color-mix(in srgb, red, blue);\n  scrollbar-width: none;\n}\n', 'src/styles/probe.css')).toEqual([]);
  });
  it('Browser-Code: Schnittstelle, die Safari 16.4 fehlt, fällt auf', async () => {
    expect(await lint('export const s = requestIdleCallback(() => {});\n', 'src/lib/probe.ts')).toEqual(['compat/compat']);
  });
  it('Server-Code wird daran nicht gemessen', async () => {
    expect(await lint('export const s = requestIdleCallback(() => {});\n', 'server/probe.ts')).toEqual([]);
  });
});
