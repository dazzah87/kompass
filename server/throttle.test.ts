// Login-Bremse: kein Aussperren der Familie durch Fremde, Zähler bleiben stehen, Flut verdrängt nichts.
import type { Context } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clientIp, ipKey } from './clientIp';
import { fillThrottleForTest, pruneThrottle, resetLoginThrottle } from './throttle';
import { ADMIN, testApp } from './test-utils';

let t = testApp();
beforeEach(async () => {
  t = testApp();
  await t.setupAdmin();
  resetLoginThrottle();
});

const login = (password: string, ip?: string, username = ADMIN.username) =>
  t.call('POST', '/auth/login', { body: { username, password }, headers: ip ? { 'x-forwarded-for': ip } : {} });

describe('Login-Bremse', () => {
  it('ein fremdes Gerät sperrt nur sich selbst – das richtige Passwort klappt von anderen Geräten', async () => {
    for (let i = 0; i < 8; i++) await login('falsch-falsch', '100.64.0.66');
    expect((await login(ADMIN.password, '100.64.0.66')).status).toBe(429);
    expect((await login(ADMIN.password, '100.64.0.10')).status).toBe(200);
  });

  it('Fehlversuche verfallen nicht nach 15 Min. – die Sperre steigt weiter', async () => {
    for (let i = 0; i < 5; i++) await login('falsch-falsch', '100.64.0.66');
    const later = Date.now() + 2 * 3600_000;
    pruneThrottle(later);
    vi.useFakeTimers({ now: later, toFake: ['Date'] });
    try {
      expect((await login('falsch-falsch', '100.64.0.66')).status).toBe(401); // 6. Versuch nach der Sperre
      expect((await login(ADMIN.password, '100.64.0.66')).status).toBe(429); // sofort wieder gesperrt
    } finally {
      vi.useRealTimers();
    }
  });

  it('eine Flut an Zählern verdrängt keine bestehenden, sondern lehnt Neue kurz ab', async () => {
    for (let i = 0; i < 3; i++) await login('falsch-falsch', '100.64.0.66'); // noch nicht gesperrt
    fillThrottleForTest(Array.from({ length: 10_050 }, (_, i) => `u:zufall-${i}@x`));
    pruneThrottle();
    for (let i = 0; i < 2; i++) expect((await login('falsch-falsch', '100.64.0.66')).status).toBe(401);
    expect((await login(ADMIN.password, '100.64.0.66')).status).toBe(429); // die 3 frühen Fehlversuche zählen noch
    const neu = await login('egal-egal-egal', '100.64.0.99', 'unbekannt'); // Fremder mit Zufallsnamen
    expect(neu.status).toBe(429);
    expect(neu.json.retryAfter).toBe(60);
  });

  it('viele gleichzeitige Logins: höchstens 4 Prüfungen auf einmal, der Rest „kurz warten“', async () => {
    const all = await Promise.all(Array.from({ length: 12 }, (_, i) => login('falsch-falsch', undefined, `zufall${i}`)));
    const busy = all.filter((r) => r.status === 429 && r.json.retryAfter === 2);
    expect(busy.length).toBeGreaterThanOrEqual(8);
  });

  it('„gerade zu viele“ abgewiesene Versuche zählen nicht als Fehlversuch (Code-Review 12.12.)', async () => {
    const all = await Promise.all(Array.from({ length: 12 }, () => login('falsch-falsch', '100.64.0.77')));
    const checked = all.filter((r) => r.status === 401).length;
    expect(checked).toBeLessThan(5); // nur geprüfte zählen – unter der Grenze von 5 je Gerät
    expect((await login(ADMIN.password, '100.64.0.77')).status).toBe(200);
  });
});

describe('Flut und IPv6', () => {
  it('ist die Liste voll, kommen echte Konten trotzdem durch – nur Fremde warten kurz', async () => {
    fillThrottleForTest(Array.from({ length: 10_050 }, (_, i) => `u:zufall-${i}@x`));
    expect((await login(ADMIN.password, '100.64.0.10')).status).toBe(200);
    expect((await login('egal-egal-egal', '100.64.0.11', 'unbekannt')).json.retryAfter).toBe(60);
  });

  it('IPv6 zählt je /64 (ein Anschluss), IPv4 je Adresse', () => {
    expect(ipKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
    expect(ipKey('2001:0db8:0001:0002:ffff:1:2:3')).toBe('2001:db8:1:2::/64');
    expect(ipKey('fe80::1')).toBe('fe80:0:0:0::/64');
    expect(ipKey('192.168.1.5')).toBe('192.168.1.5');
    // Tailscale (privat, fc00::/7): jedes Gerät zählt für sich, sonst sperrt ein Gerät alle
    expect(ipKey('fd7a:115c:a1e0:ab12:4843:cd96:6258:b240')).not.toBe(ipKey('fd7a:115c:a1e0:ab12:4843:cd96:6263:1a47'));
    expect(ipKey('FD7A:115C:A1E0::1')).toBe('fd7a:115c:a1e0::1');
  });
});

describe('Client-Adresse', () => {
  const ctx = (peer: string, fwd?: string) =>
    ({
      env: { incoming: { socket: { remoteAddress: peer } } },
      req: { header: (n: string) => (n === 'x-forwarded-for' ? fwd : undefined) },
    }) as unknown as Context;

  it('X-Forwarded-For gilt nur vom Proxy (localhost; mit TRUST_PROXY=1 auch eigenes Netz)', () => {
    expect(clientIp(ctx('127.0.0.1', '100.64.0.5'))).toBe('100.64.0.5'); // tailscale serve
    expect(clientIp(ctx('192.168.1.20', '127.0.0.1'))).toBe('192.168.1.20'); // direkt, gefälscht
    process.env.TRUST_PROXY = '1';
    try {
      expect(clientIp(ctx('172.17.0.1', '203.0.113.9'))).toBe('203.0.113.9'); // Proxy im eigenen Netz
      expect(clientIp(ctx('203.0.113.50', '127.0.0.1'))).toBe('203.0.113.50'); // fremd, gefälscht
    } finally {
      delete process.env.TRUST_PROXY;
    }
  });
});
