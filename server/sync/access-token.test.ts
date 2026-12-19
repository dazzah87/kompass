// Konto ohne Zugangsschlüssel (Zugangsdaten nicht lesbar, nie fertig verbunden): klare Meldung „neu verbinden“,
// statt mit „Bearer undefined“ beim Anbieter anzufragen.
import { afterEach, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types.ts';
import { SyncError } from './adapter.ts';
import { google } from './google.ts';
import { microsoft } from './microsoft.ts';

const acc = (provider: 'google' | 'microsoft'): SyncAccountPrivate => ({
  id: 'a1',
  memberId: null,
  provider,
  email: 'nutzer1@example.org',
  calendars: [],
  defaultCalendarId: null,
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  secret: {},
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ['google', google],
  ['microsoft', microsoft],
] as const)('%s: ohne Zugangsschlüssel ⇒ „neu verbinden“, keine Anfrage', async (p, adapter) => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const err = await adapter.calendars(acc(p)).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(SyncError);
  expect(err).toMatchObject({ status: 401, reconnect: true });
  expect(fetch).not.toHaveBeenCalled();
});
