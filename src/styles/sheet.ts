// Test-Hilfe: eine Stilvorlage lesen, wie der Browser sie bekommt – mit allen Teilen (`@import './calendar/grid.css'`) an ihrer Stelle.
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('./', import.meta.url);

/** Bereiche: calendar.css, layout.css … (die Teile liegen in Ordnern gleichen Namens) */
export const SHEETS = readdirSync(dir).filter((f) => f.endsWith('.css'));

export const sheet = (file: string): string =>
  readFileSync(new URL(file, dir), 'utf8').replace(/^@import '\.\/(.+)';$/gm, (_, part: string) => sheet(part));
