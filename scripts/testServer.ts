// Testserver der Browser-Tests (e2e/setup.ts: node --import ./scripts/testServer.ts server/index.ts): feste Uhr und kein Internet.
// Sonst hinge das Ergebnis daran, ob ein Radiosender oder Nachrichtendienst gerade antwortet – in GitHub anders als lokal.
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';
import { isIP } from 'node:net';
import { TestDate } from './testClock.ts';

globalThis.Date = TestDate;

const lookup = dns.lookup;
dns.lookup = ((host: string, ...rest: unknown[]) => {
  if (!host || host === 'localhost' || isIP(host)) return (lookup as (...a: unknown[]) => void)(host, ...rest);
  const done = rest.at(-1) as (e: Error) => void;
  queueMicrotask(() => done(Object.assign(new Error(`Kein Internet in Browser-Tests (${host})`), { code: 'ENOTFOUND' })));
}) as typeof dns.lookup;
syncBuiltinESMExports();
