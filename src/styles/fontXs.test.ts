// 12 px (--fs-xs) nur an festen Stellen mit knappem Platz (docs/GUIDELINES.md).
// Neue Stelle? Erst prüfen, ob 14 px (--fs-sm) passt – sonst hier begründet eintragen.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ALLOWED: Record<string, string[]> = {
  // Wochen-/Monatsraster: Platz pro Termin ist fest
  'calendar.css': [
    '.blk .bm',
    '.blk .tx .bm',
    '.blk .bt, .blk .tx .bt',
    '.badge',
    '.mkw',
    '.mchip',
    '.mchip .mt',
    '.mbar',
    '.mmore',
    '.ag-time > small:only-child',
    '.ag-who .avatar',
    '.blk .away-chip',
  ],
  // Zusatzzeile unter Aufgaben, Abschnitts-Überschrift in Großbuchstaben, Plaketten an Personen
  'components.css': ['.item .meta', '.sep', '.member-pick .avatar.on::after', '.member-pick .fam'],
  'forms.css': ['.wx-day b'],
  // Leiste am iPhone, Monatsansicht am iPhone, Plakette am Ring
  'layout.css': ['.nav-btn', '.ring-btn .tag', '.month .mchip', '.mkw', '.month .mbar'],
  'school.css': ['.tt-time small'],
  'settings.css': ['.role', '.color-opt', '.set-row .scope'],
  // Jahreskalender und Mini-Kalender (Tageszahlen), Datumsspalte, kleine Plaketten
  'vacation.css': [
    '.ym-wd',
    '.yd',
    '.yd, .year-grid.pickable .yd',
    '.feed-month',
    '.feed-date span',
    '.bridge-tag',
    '.care-badge',
    '.mini-cal b',
    '.mini-cal small',
    '.plan-bar',
  ],
  'views.css': ['.evmap-osm'],
};

const dir = new URL('./', import.meta.url);
const used = (f: string) => {
  const css = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[2]?.includes('var(--fs-xs)'))
    .map((m) => (m[1] ?? '').trim().replace(/\s+/g, ' '));
};

describe('12 px nur an erlaubten Stellen', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.css') && f !== 'theme.css');
  it.each(files)('%s', (f) => {
    expect([...new Set(used(f))].sort()).toEqual([...(ALLOWED[f] ?? [])].sort());
  });
});
