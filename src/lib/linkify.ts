/** Text in Stuecke zerlegen; Web-Adressen (z. B. calendar.google.com) werden zu Links. */
export type Part = { text: string; href?: string };

const DOMAIN = /\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|de|org|net|io|apple)(?:\/[^\s)]*)?)/gi;

export function linkify(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(DOMAIN)) {
    const raw = (m[1] ?? '').replace(/[.,;:]+$/, '');
    const at = m.index!;
    if (at > last) parts.push({ text: text.slice(last, at) });
    parts.push({ text: raw, href: raw.startsWith('http') ? raw : `https://${raw}` });
    last = at + raw.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
