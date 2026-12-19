// Abdeckung je Datei: Die Gesamtgrenze (vitest.config.ts) versteckt schwach getestete Dateien. Hier gilt für jede
// Datei eine Untergrenze. Ältere schwache Dateien stehen in KNOWN mit ihrem Stand vom 19.12.2026 – sie dürfen nur steigen.
//   node scripts/coverage-floor.ts            (nach vitest --coverage, liest coverage/coverage-summary.json)
import { existsSync, readFileSync } from 'node:fs';

export const FLOOR = { lines: 80, branches: 60 };

/** Bis zum Nachziehen geduldet: Mindeststand je Datei (nach besseren Tests anheben oder streichen) */
export const KNOWN: Record<string, { lines: number; branches: number }> = {
  'server/macSleep.ts': { lines: 25, branches: 22 },
  'server/cliGuard.ts': { lines: 46, branches: 60 },
  'src/addons/music/lib/logoFill.ts': { lines: 48, branches: 60 },
  'server/routes/testing.ts': { lines: 52, branches: 20 },
  'server/openHolidays.ts': { lines: 77, branches: 60 },
  'server/addons/music/plex/coverStore.ts': { lines: 79, branches: 60 },
  'src/hooks/dialog.ts': { lines: 80, branches: 50 },
  'server/routes/stream.ts': { lines: 80, branches: 40 },
  'server/logTime.ts': { lines: 80, branches: 0 },
  'server/sync/icsZone.ts': { lines: 80, branches: 50 },
  'shared/palette.ts': { lines: 80, branches: 25 },
  'src/addons/music/lib/lastStation.ts': { lines: 80, branches: 50 },
  'src/lib/newContact.ts': { lines: 80, branches: 50 },
};

type Pct = { total: number; pct: number };
export type Summary = Record<string, { lines: Pct; branches: Pct }>;

/** Dateien unter ihrer Grenze, als lesbare Zeilen. Dateien ohne Zeilen bzw. ohne Verzweigungen zählen dort nicht. */
export function tooLow(summary: Summary, root: string, known = KNOWN): string[] {
  const out: string[] = [];
  for (const [path, v] of Object.entries(summary)) {
    if (path === 'total') continue;
    const file = path.startsWith(root) ? path.slice(root.length).replace(/^\//, '') : path;
    const min = known[file] ?? FLOOR;
    if (v.lines.total > 0 && v.lines.pct < min.lines) out.push(`${file}: Zeilen ${v.lines.pct} % < ${min.lines} %`);
    if (v.branches.total > 0 && v.branches.pct < min.branches) out.push(`${file}: Verzweigungen ${v.branches.pct} % < ${min.branches} %`);
  }
  return out;
}

if (import.meta.main) {
  const file = 'coverage/coverage-summary.json';
  if (!existsSync(file)) {
    console.error(`✘ ${file} fehlt – erst „npx vitest run --coverage“`);
    process.exit(1);
  }
  const low = tooLow(JSON.parse(readFileSync(file, 'utf8')) as Summary, process.cwd());
  if (low.length) {
    console.error(`✘ Abdeckung je Datei unter der Grenze (Tests ergänzen, Grenze nie senken):\n  ${low.join('\n  ')}`);
    process.exit(1);
  }
  console.log(
    `jede Datei ≥ ${FLOOR.lines} % Zeilen und ≥ ${FLOOR.branches} % Verzweigungen (${Object.keys(KNOWN).length} ältere Ausnahmen)`,
  );
}
