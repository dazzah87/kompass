// Minimaler Leser fuer WebDAV/CalDAV-Antworten (207 Multi-Status). Namensraum-Praefixe werden ignoriert.
// Bewusst klein statt einer XML-Bibliothek: CalDAV-Antworten haben eine feste, flache Struktur.

/** props: genau die angefragten Eigenschaften (fehlende = '') */
export interface DavResponse<K extends string = string> { href: string; props: Record<K, string> }

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Text eines Elements: CDATA auspacken, Entities dekodieren */
export function decode(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c: string) => c.replace(/&/g, '&amp;')) // CDATA-Inhalt unveraendert lassen
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
      e.startsWith('#') ? String.fromCodePoint(e.charAt(1).toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? m)
    .trim();
}

/** Alle Elemente mit lokalem Namen `name` (beliebiges Praefix); liefert ihren inneren Inhalt (roh) */
export function elements(xml: string, name: string): string[] {
  const re = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>)`, 'gi');
  return [...xml.matchAll(re)].map((m) => m[1] ?? '');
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
