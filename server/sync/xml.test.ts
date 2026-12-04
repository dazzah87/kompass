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
    expect(elements('<a:x/><b:x>1</b:x>', 'x')).toEqual(['', '1']);
  });
});
