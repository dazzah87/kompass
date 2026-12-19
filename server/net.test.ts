import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fetchIcs, isPrivateIp, normalizeFeedUrl, request } from './net';

describe('isPrivateIp – Heimnetz/Server darf nie Ziel eines Kalender-Links sein', () => {
  const blocked = [
    // IPv4
    '127.0.0.1',
    '127.255.255.254',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '100.127.255.255',
    '0.0.0.0',
    '192.0.0.8',
    '198.18.0.1',
    '198.19.255.255',
    '224.0.0.1',
    '240.0.0.1',
    '255.255.255.255',
    // IPv6
    '::1',
    '::',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    'fe90::1',
    'febf::1',
    'fec0::1',
    'ff02::1',
    // IPv4 in IPv6 versteckt (so schreibt der Browser/URL-Parser sie um!)
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '::ffff:c0a8:101',
    '::FFFF:192.168.1.1',
    '::127.0.0.1',
    '::7f00:1',
    '64:ff9b::7f00:1',
    '64:ff9b::192.168.0.1',
    '64:ff9b:1::a00:1',
    '2002:7f00:1::',
    '2002:c0a8:101::1',
    '2001:0:4136:e378:8000:63bf:80ff:fffe', // Teredo -> 127.0.0.1
    'fe80::1%eth0',
  ];
  const allowed = [
    '8.8.8.8',
    '1.1.1.1',
    '172.15.255.255',
    '172.32.0.1',
    '100.63.255.255',
    '100.128.0.1',
    '192.0.2.1',
    '198.20.0.1',
    '223.255.255.255',
    '2001:4860:4860::8888',
    '2606:4700::1111',
    '::ffff:8.8.8.8',
    '::ffff:808:808',
    '64:ff9b::808:808',
    '2002:808:808::1',
  ];
  it.each(blocked)('blockiert %s', (ip) => expect(isPrivateIp(ip)).toBe(true));
  it.each(allowed)('erlaubt %s', (ip) => expect(isPrivateIp(ip)).toBe(false));
  it('Unsinn gilt als privat (lieber blockieren)', () => {
    for (const x of ['', 'localhost', 'abc', '999.1.1.1', ':::1']) expect(isPrivateIp(x)).toBe(true);
  });
});

describe('Kalender-Adresse', () => {
  it('nur https; webcal wird https', () => {
    expect(normalizeFeedUrl('  webcal://example.org/k.ics ').toString()).toBe('https://example.org/k.ics');
    for (const bad of [
      'http://example.org/k.ics',
      'file:///etc/passwd',
      'ftp://example.org/k',
      'javascript:alert(1)',
      'data:text/calendar,x',
    ]) {
      expect(() => normalizeFeedUrl(bad)).toThrow();
    }
    expect(() => normalizeFeedUrl('kein link')).toThrow();
  });

  it('IP-Literale in jeder Schreibweise werden vor dem Verbinden abgelehnt', async () => {
    for (const u of [
      'https://[::ffff:127.0.0.1]/k.ics',
      'https://[::ffff:192.168.1.1]/k.ics',
      'https://[64:ff9b::7f00:1]/k.ics',
      'https://0x7f.1/k.ics',
      'https://2130706433/k.ics',
    ]) {
      await expect(request(new URL(u)), u).rejects.toThrow(/privates Netz/);
    }
  });
});

// Echter kleiner Server (nur mit ALLOW_PRIVATE_FEEDS=1 erreichbar): Weiterleitungen, Groesse, Inhalt
describe('Abruf (lokaler Testserver)', () => {
  let server: Server;
  let base = '';
  const ICS = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n';
  beforeAll(async () => {
    process.env.ALLOW_PRIVATE_FEEDS = '1';
    server = createServer((req, res) => {
      const u = req.url ?? '';
      if (u === '/ok.ics') return res.end(ICS);
      if (u.startsWith('/hop')) return res.writeHead(302, { location: `/hop${u.length}` }).end();
      if (u === '/to-ok') return res.writeHead(301, { location: '/ok.ics' }).end();
      if (u === '/html') return res.end('<html>Anmeldung</html>');
      if (u === '/404') return res.writeHead(404).end();
      if (u === '/drip') {
        res.writeHead(200);
        const t = setInterval(() => res.write('x'), 50);
        res.on('close', () => clearInterval(t));
        return;
      }
      if (u === '/big') {
        res.write(ICS);
        const chunk = Buffer.alloc(1024 * 1024, 'x');
        for (let i = 0; i < 11; i++) res.write(chunk);
        return res.end();
      }
      res.writeHead(500).end();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    delete process.env.ALLOW_PRIVATE_FEEDS;
    server.close();
  });

  it('folgt Weiterleitungen (geprüft), höchstens 4', async () => {
    expect(await fetchIcs(`${base}/to-ok`)).toContain('BEGIN:VCALENDAR');
    await expect(fetchIcs(`${base}/hop`)).rejects.toThrow(/Zu viele Weiterleitungen/);
  });
  it('lehnt Nicht-Kalender, Fehler und zu große Antworten ab', async () => {
    await expect(fetchIcs(`${base}/html`)).rejects.toThrow(/kein gültiger iCal/);
    await expect(fetchIcs(`${base}/404`)).rejects.toThrow(/HTTP 404/);
    await expect(fetchIcs(`${base}/big`)).rejects.toThrow(/zu groß/);
  });
  it('bricht einen Server ab, der Byte für Byte tröpfelt (Gesamtzeit, nicht nur Pausen)', async () => {
    const t0 = Date.now();
    await expect(request(new URL(`${base}/drip`), { deadlineMs: 400 })).rejects.toThrow(/Zeitüberschreitung/);
    // als Netzfehler erkennbar (iCloud-Sync: „vielleicht schon angekommen“ statt Rohtext)
    await expect(request(new URL(`${base}/drip`), { deadlineMs: 400 })).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});
