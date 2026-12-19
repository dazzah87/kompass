import { createServer, type Server } from 'node:http';
import { createServer as createTcpServer, type AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { icyTitle, metaText, streamTitle } from './icy.ts';

/** Ton-Bytes, dann Länge/16, dann Angabe (mit Nullen aufgefüllt) */
const block = (metaint: number, meta: string) => {
  const m = Buffer.from(meta);
  const len = Math.ceil(m.length / 16);
  return Buffer.concat([Buffer.alloc(metaint, 0xff), Buffer.from([len]), m, Buffer.alloc(len * 16 - m.length)]);
};

describe('ICY: Titel aus dem Stream lesen', () => {
  it('liest StreamTitle nach metaint Bytes', () => {
    expect(icyTitle(block(8, "StreamTitle='Band - Lied';StreamUrl='';"), 8)).toBe('Band - Lied');
  });
  it('Umlaute: UTF-8 bleibt, Latin-1 wird erkannt (kein „�“)', () => {
    expect(metaText(Buffer.from('Die Ärzte - Zu spät', 'utf8'))).toBe('Die Ärzte - Zu spät');
    expect(metaText(Buffer.from('Die Ärzte - Zu spät', 'latin1'))).toBe('Die Ärzte - Zu spät');
    const latin = Buffer.concat([Buffer.alloc(4, 0xff), Buffer.from([2]), Buffer.from("StreamTitle='Ärzte';", 'latin1'), Buffer.alloc(12)]);
    expect(icyTitle(latin, 4)).toBe('Ärzte');
  });
  it('Apostroph im Titel bleibt', () => {
    expect(icyTitle(block(4, "StreamTitle='Guns N' Roses - Patience';"), 4)).toBe("Guns N' Roses - Patience");
  });
  it('zu wenig Bytes ⇒ weiterlesen; leere Angaben überspringen, bis ein Titel kommt', () => {
    const b = block(8, "StreamTitle='Band - Lied';");
    expect(icyTitle(b.subarray(0, 8), 8)).toBeUndefined();
    expect(icyTitle(b.subarray(0, 12), 8)).toBeUndefined();
    const empty = Buffer.concat([Buffer.alloc(8), Buffer.from([0])]);
    expect(icyTitle(empty, 8)).toBeUndefined();
    expect(icyTitle(block(8, "StreamUrl='x';"), 8)).toBeUndefined();
    expect(icyTitle(block(8, "StreamTitle='';"), 8)).toBeUndefined();
    // wie bei vielen Verteilern: erst leer, dann ohne Titel, dann der Titel
    expect(icyTitle(Buffer.concat([empty, block(8, "StreamUrl='x';"), block(8, "StreamTitle='Band - Lied';")]), 8)).toBe('Band - Lied');
  });
  it('was `skip` verwirft (z. B. nur der Sendername), wird übersprungen', () => {
    const two = Buffer.concat([block(8, "StreamTitle='JAM FM Berlin';"), block(8, "StreamTitle='Ashe - Stop The Wedding!';")]);
    expect(icyTitle(two, 8)).toBe('JAM FM Berlin');
    expect(icyTitle(two, 8, (t) => t === 'JAM FM Berlin')).toBe('Ashe - Stop The Wedding!');
    expect(icyTitle(two.subarray(0, 40), 8, (t) => t === 'JAM FM Berlin')).toBeUndefined();
  });
});

describe('ICY: Abruf', () => {
  let server: Server;
  let base = '';
  let seenHeader: string | undefined;
  beforeAll(async () => {
    process.env.ALLOW_PRIVATE_FEEDS = '1';
    server = createServer((req, res) => {
      seenHeader = req.headers['icy-metadata'] as string | undefined;
      if (req.url === '/weiter') {
        res.writeHead(302, { Location: '/live' });
        return res.end();
      }
      if (req.url === '/leer') {
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'icy-metaint': '16' });
        res.write(Buffer.concat([Buffer.alloc(16), Buffer.from([0])]));
        return;
      } // Ton, aber nie ein Titel
      if (req.url === '/name') {
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'icy-metaint': '16' });
        res.write(block(16, "StreamTitle='Sender Berlin';"));
        setTimeout(() => res.write(block(16, "StreamTitle='Band - Lied';")), 50);
        return;
      } // erst nur der Sendername, dann das Lied
      if (req.url === '/spaet') {
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'icy-metaint': '16' });
        res.write(Buffer.concat([Buffer.alloc(16), Buffer.from([0])]));
        setTimeout(() => res.write(block(16, "StreamTitle='Später - Lied';")), 50);
        return;
      }
      if (req.url === '/ohne') {
        res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
        res.write(Buffer.alloc(100));
        return;
      } // nie zu Ende
      res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'icy-metaint': '16' });
      res.write(block(16, "StreamTitle='Band - Lied';")); // Verbindung bleibt offen wie ein echter Stream
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
    delete process.env.ALLOW_PRIVATE_FEEDS;
  });

  it('folgt der Weiterleitung, fragt nach den Angaben und schließt nach dem ersten Titel', async () => {
    expect(await streamTitle(`${base}/weiter`)).toBe('Band - Lied');
    expect(seenHeader).toBe('1');
  });
  it('Titel erst in einer späteren Angabe ⇒ wird gefunden; nie ein Titel ⇒ null nach der Frist, kein Fehler', async () => {
    expect(await streamTitle(`${base}/spaet`)).toBe('Später - Lied');
    expect(await streamTitle(`${base}/name`, (t) => t === 'Sender Berlin')).toBe('Band - Lied');
    expect(await streamTitle(`${base}/leer`, undefined, 200)).toBeNull();
  });
  it('Sender ohne Angaben ⇒ null, ohne auf das Ende des Streams zu warten', async () => {
    expect(await streamTitle(`${base}/ohne`)).toBeNull();
  });
  it('Kopfzeilen nur mit \\n statt \\r\\n (wie bei JAM FM) ⇒ trotzdem lesbar', async () => {
    const raw = createTcpServer((c) =>
      c.once('data', () =>
        c.write(Buffer.concat([Buffer.from('HTTP/1.0 200 OK\nicy-metaint: 16\n\n'), block(16, "StreamTitle='Band - Lied';")])),
      ),
    );
    await new Promise<void>((r) => raw.listen(0, '127.0.0.1', r));
    try {
      expect(await streamTitle(`http://127.0.0.1:${(raw.address() as AddressInfo).port}/`)).toBe('Band - Lied');
    } finally {
      raw.close();
    }
  });
  it('nur https (ohne Ausnahme für Tests)', async () => {
    delete process.env.ALLOW_PRIVATE_FEEDS;
    await expect(streamTitle(`${base}/live`)).rejects.toThrow(/https/);
    process.env.ALLOW_PRIVATE_FEEDS = '1';
  });
});

describe('ICY: kein Umweg ins Heimnetz', () => {
  it('Adresse mit privater IP wird abgelehnt (guardedLookup greift bei IP-Adressen nicht)', async () => {
    await expect(streamTitle('https://10.0.0.5:8443/live')).rejects.toThrow(/privates Netz/);
    await expect(streamTitle('https://[::1]/live')).rejects.toThrow(/privates Netz/);
  });
});
