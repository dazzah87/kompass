import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { refreshQueries } from './refreshQueries';

/** Abfrage „todos“ mit Beobachter; jeder Abruf liest den Stand am „Server“ sofort, antwortet aber erst auf `answer()` */
function setup() {
  const qc = new QueryClient();
  const server = { value: 'alt', calls: 0 };
  const waiting: (() => void)[] = [];
  const observer = new QueryObserver(qc, {
    queryKey: ['todos'],
    queryFn: () => {
      server.calls++;
      const seen = server.value;
      return new Promise<string>((resolve) => waiting.push(() => resolve(seen)));
    },
  });
  const stop = observer.subscribe(() => undefined);
  const answer = async () => {
    waiting.splice(0).forEach((f) => f());
    await new Promise((r) => setTimeout(r, 5));
  };
  return { qc, server, answer, stop, data: () => qc.getQueryData(['todos']) };
}

describe('refreshQueries', () => {
  for (const key of ['todos', undefined])
    it(`Änderung während des ersten Abrufs geht nicht verloren (${key ?? 'alle'})`, async () => {
      const t = setup();
      t.server.value = 'neu'; // der erste Abruf hat „alt“ schon gelesen
      const done = refreshQueries(t.qc, key);
      await t.answer();
      expect(t.data()).toBe('alt');
      await t.answer();
      await done;
      expect(t.data()).toBe('neu');
      t.stop();
    });

  it('Daten schon da: genau ein neuer Abruf', async () => {
    const t = setup();
    await t.answer();
    t.server.value = 'neu';
    const done = refreshQueries(t.qc, 'todos');
    await t.answer();
    await done;
    expect([t.data(), t.server.calls]).toEqual(['neu', 2]);
    t.stop();
  });

  it('andere Daten bleiben unberührt', async () => {
    const t = setup();
    await refreshQueries(t.qc, 'members');
    expect(t.server.calls).toBe(1);
    t.stop();
  });
});
