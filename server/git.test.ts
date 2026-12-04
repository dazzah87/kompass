import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitInfo } from './git.ts';

describe('gitInfo', () => {
  it('liefert kurze Commit-Nummer und Datum im Projekt', () => {
    const g = gitInfo();
    expect(g.commit).toMatch(/^[0-9a-f]{7,40}$/);
    expect(Date.parse(g.date!)).not.toBeNaN();
  });

  it('ohne git-Ordner (z. B. Docker) null statt Fehler', () => {
    expect(gitInfo(mkdtempSync(join(tmpdir(), 'kompass-nogit-')))).toEqual({ commit: null, date: null });
  });
});
