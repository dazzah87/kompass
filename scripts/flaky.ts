// Wacklige Browser-Tests sichtbar machen: In GitHub läuft ein gescheiterter Test einmal neu (retries: 1). Klappt er
// dann, ist der Lauf grün – der Wackler fiele nie auf. Dieses Skript liest den Playwright-Bericht und schreibt jeden
// Test, der erst im zweiten Anlauf bestand, als Warnung und in die Zusammenfassung des Laufs.
//   node scripts/flaky.ts playwright-ergebnis.json
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

type Spec = { title: string; file: string; tests: { status: string; projectName?: string }[] };
type Suite = { title: string; specs?: Spec[]; suites?: Suite[] };
export type Report = { suites?: Suite[] };

/** Alle Tests mit Status „flaky“ (erst nach Wiederholung bestanden) als „Datei › Gruppe › Test“. */
export function flakyTests(report: Report): string[] {
  const out: string[] = [];
  const walk = (s: Suite, path: string[]) => {
    for (const spec of s.specs ?? []) {
      if (spec.tests.some((t) => t.status === 'flaky')) out.push([spec.file, ...path, spec.title].filter(Boolean).join(' › '));
    }
    for (const child of s.suites ?? []) walk(child, child.title && !child.title.endsWith('.ts') ? [...path, child.title] : path);
  };
  for (const s of report.suites ?? []) walk(s, []);
  return out;
}

if (import.meta.main) {
  const file = process.argv[2] ?? 'playwright-ergebnis.json';
  if (!existsSync(file)) {
    console.log(`(kein Bericht ${file})`);
    process.exit(0);
  }
  const flaky = flakyTests(JSON.parse(readFileSync(file, 'utf8')) as Report);
  for (const t of flaky) console.log(`::warning title=Wackliger Browser-Test::${t} bestand erst im zweiten Anlauf`);
  const summary = flaky.length
    ? `### Wacklige Browser-Tests (${flaky.length})\nBestanden erst im zweiten Anlauf – Ursache suchen, nicht abschalten:\n\n${flaky.map((t) => `- ${t}`).join('\n')}\n`
    : '### Wacklige Browser-Tests\nKeine.\n';
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  else console.log(summary);
}
