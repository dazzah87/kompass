import { describe, expect, it } from 'vitest';
import { decode, elements, has, responses } from './xml';

const MULTI = `<?xml version="1.0" encoding="UTF-8"?>
<multistatus xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:CS="http://calendarserver.org/ns/">
 <response>
  <href>/123/calendars/home/</href>
  <propstat><prop><displayname>Privat &amp; Familie</displayname><resourcetype><collection/><C:calendar/></resourcetype></prop><status>HTTP/1.1 200 OK</status></propstat>
  <propstat><prop><C:calendar-color/></prop><status>HTTP/1.1 404 Not Found</status></propstat>
 </response>
 <d:response xmlns:d="DAV:">
  <d:href>/123/calendars/inbox/</d:href>
  <d:propstat><d:prop><d:displayname>Inbox</d:displayname><d:resourcetype><d:collection/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>
 </d:response>
 <response><href>/123/calendars/home/a.ics</href><propstat><prop><getetag>"e1"</getetag><C:calendar-data><![CDATA[BEGIN:VCALENDAR
SUMMARY:A & B <x>
END:VCALENDAR]]></C:calendar-data></prop><status>HTTP/1.1 200 OK</status></propstat></response>
</multistatus>`;

describe('DAV-XML', () => {
  it('liest Antworten mit beliebigen Präfixen, nur erfolgreiche Eigenschaften', () => {
    const r = responses(MULTI, ['displayname', 'resourcetype', 'calendar-color', 'getetag', 'calendar-data']);
    expect(r.map((x) => x.href)).toEqual(['/123/calendars/home/', '/123/calendars/inbox/', '/123/calendars/home/a.ics']);
    expect(decode(r[0]!.props.displayname)).toBe('Privat & Familie');
    expect(has(r[0]!.props.resourcetype, 'calendar')).toBe(true);
    expect(has(r[1]!.props.resourcetype, 'calendar')).toBe(false);
    expect(r[0]!.props['calendar-color']).toBe(''); // 404-Propstat ignoriert
    expect(decode(r[2]!.props.getetag)).toBe('"e1"');
    expect(decode(r[2]!.props['calendar-data'])).toBe('BEGIN:VCALENDAR\nSUMMARY:A & B <x>\nEND:VCALENDAR');
  });
  it('dekodiert Entities und erkennt leere Elemente', () => {
    expect(decode('&lt;a&gt; &#228; &#xFC; &quot;')).toBe('<a> ä ü "');
    // ungültige Nummer: bleibt stehen, statt den Abgleich mit RangeError abzubrechen
    expect(decode('a &#x110000; b &#99999999999;')).toBe('a &#x110000; b &#99999999999;');
    expect(elements('<a:x/><b:x>1</b:x>', 'x')).toEqual(['', '1']);
  });

  it('liefert dasselbe wie der frühere Regex (Gegenprobe über viele Formen)', () => {
    const old = (xml: string, name: string) =>
      [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>)`, 'gi'))].map(
        (m) => m[1] ?? '',
      );
    const samples = [
      MULTI,
      '<x a="1">a<x>b</x>c</x>',
      '<x>ohne Ende',
      '<x/><X>gross</X>',
      '<xy>nein</xy><x >ja</x>',
      '<x a="/">s</x>',
      '<d:x>1</d:x><x>2</x><x/>',
      '</x><x>3</x>',
      '<x\n>4</x>',
      '<x>5</x ><x>6</x>',
      '<x>a<y>b</y></x><x/><x>',
      '<![CDATA[<x>]]><x>7</x>',
    ];
    for (const xml of samples) for (const name of ['x', 'response', 'href', 'status']) expect(elements(xml, name)).toEqual(old(xml, name));
  });

  it('viele offene Tags ohne Ende blockieren nicht (feindlicher Server)', () => {
    const t = performance.now();
    expect(elements('<response>'.repeat(200_000), 'response')).toEqual([]);
    expect(elements('<response a="'.repeat(200_000), 'response')).toEqual([]);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});
