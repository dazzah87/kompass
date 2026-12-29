import { expect, it, vi } from 'vitest';

it('Feste Uhr: neu laden verschiebt sie nicht noch einmal', async () => {
  const { TestDate: first } = await import('./testClock.ts');
  globalThis.Date = first;
  const before = Date.now();
  vi.resetModules();
  const { TestDate: again } = await import('./testClock.ts');
  expect(Math.abs(again.now() - before)).toBeLessThan(5000);
  expect(new again()).toBeInstanceOf(Date);
  expect(new again(0).getTime()).toBe(0);
});
