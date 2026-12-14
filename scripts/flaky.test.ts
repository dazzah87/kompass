import { describe, expect, it } from 'vitest';
import { flakyTests, type Report } from './flaky.ts';

const report: Report = {
  suites: [
    {
      title: 'wand.spec.ts',
      specs: [{ title: 'oben', file: 'wand.spec.ts', tests: [{ status: 'expected' }] }],
      suites: [
        {
          title: 'Wand-iPad',
          specs: [
            { title: 'abhaken', file: 'wand.spec.ts', tests: [{ status: 'flaky' }] },
            { title: 'löschen', file: 'wand.spec.ts', tests: [{ status: 'unexpected' }] },
          ],
        },
      ],
    },
  ],
};

describe('wacklige Browser-Tests', () => {
  it('meldet nur, was erst im zweiten Anlauf bestand – mit Datei und Gruppe', () => {
    expect(flakyTests(report)).toEqual(['wand.spec.ts › Wand-iPad › abhaken']);
  });

  it('leerer Bericht ⇒ nichts', () => {
    expect(flakyTests({})).toEqual([]);
  });
});
