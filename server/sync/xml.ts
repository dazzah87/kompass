// Minimaler Leser fuer WebDAV/CalDAV-Antworten (207 Multi-Status). Namensraum-Praefixe werden ignoriert.
// Bewusst klein statt einer XML-Bibliothek: CalDAV-Antworten haben eine feste, flache Struktur.

/** props: genau die angefragten Eigenschaften (fehlende = '') */
export interface DavResponse<K extends string = string> { href: string; props: Record<K, string> }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Zeichen zur Nummer; ungültige (z. B. &#x110000;) bleiben als Text stehen, statt den ganzen Abgleich abzubrechen */
const codePoint = (n: number, raw: string) => (Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : raw);

/** Text eines Elements: CDATA auspacken, Entities dekodieren */
export function decode(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c: string) => c.replace(/&/g, '&amp;')) // CDATA-Inhalt unveraendert lassen
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
      e.startsWith('#') ? codePoint(e.charAt(1).toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)), m) : ENTITIES[e] ?? m)
    .trim();
}

/** Alle Elemente mit lokalem Namen `name` (beliebiges Praefix); liefert ihren inneren Inhalt (roh) */
/** Lineare Suche statt eines Regex über den ganzen Text: ein feindlicher Server mit vielen offenen Tags ohne Ende
 *  würde einen Regex quadratisch suchen lassen und den Server blockieren. Wie zuvor: erstes passendes Ende, keine Verschachtelung. */
export function elements(xml: string, name: string): string[] {
  const want = name.toLowerCase();
  const opens: { at: number; body: number; self: boolean }[] = [];
  const closes: { at: number; end: number }[] = [];
  const tag = /<(\/?)(?:[\w-]+:)?([\w-]+)/g;
  let gt = -1; // nächstes '>' – wandert nur vorwärts
  for (let m = tag.exec(xml); m; m = tag.exec(xml)) {
    if (m[2]!.toLowerCase() !== want) continue;
    const after = m.index + m[0].length;
    const next = xml.charAt(after);
    if (m[1]) { if (next === '>') closes.push({ at: m.index, end: after + 1 }); continue; }
    if (next !== '>' && next !== '/' && !/\s/.test(next)) continue;
    if (gt < after) gt = xml.indexOf('>', after);
    if (gt < 0) break; // kein '>' mehr: kein weiteres Element
    opens.push({ at: m.index, body: gt + 1, self: xml.charAt(gt - 1) === '/' && gt - 1 >= after });
  }
  const out: string[] = [];
  let ci = 0;
  let used = 0;
  for (const o of opens) {
    if (o.at < used) continue;
    if (o.self) { out.push(''); used = o.body; continue; }
    while (ci < closes.length && closes[ci]!.at < o.body) ci++;
    const c = closes[ci];
    if (!c) continue;
    out.push(xml.slice(o.body, c.at));
    used = c.end;
  }
  return out;
}

export const first = (xml: string, name: string): string | undefined => elements(xml, name)[0];
export const has = (xml: string, name: string): boolean => elements(xml, name).length > 0;

/** Alle <response>-Bloecke; props enthaelt den rohen Inhalt jeder Eigenschaft aus erfolgreichen propstats */
export function responses<K extends string>(xml: string, props: readonly K[]): DavResponse<K>[] {
  return elements(xml, 'response').map((block) => {
    const ok = elements(block, 'propstat').filter((ps) => /\s2\d\d\s/.test(` ${decode(first(ps, 'status') ?? 'HTTP/1.1 200 OK')} `)).join('');
    const scope = ok || block;
    return { href: decode(first(block, 'href') ?? ''), props: Object.fromEntries(props.map((p) => [p, first(scope, p) ?? ''])) as Record<K, string> };
  });
}
