import { describe, expect, it } from 'vitest';
import { parseSse } from './sse';

describe('SSE lesen', () => {
  it('ganze Nachrichten heraus, Unvollständiges bleibt im Rest', () => {
    const r = parseSse('event: STATUS\ndata: {"items":[]}\nid: HA-1\n\nevent: KEEP-ALIVE\ndata:\n\nevent: NOT');
    expect(r.messages).toEqual([
      { event: 'STATUS', data: '{"items":[]}', id: 'HA-1' },
      { event: 'KEEP-ALIVE', data: '', id: '' },
    ]);
    expect(r.rest).toBe('event: NOT');
  });
  it('Windows-Zeilenenden, Kommentare, mehrzeilige Daten', () => {
    const r = parseSse(': hallo\r\nevent: EVENT\r\ndata: a\r\ndata: b\r\n\r\n');
    expect(r.messages).toEqual([{ event: 'EVENT', data: 'a\nb', id: '' }]);
    expect(r.rest).toBe('');
  });
});
