// Logo eines Senders auf seiner Startseite finden: erst das App-Symbol (quadratisch, passt in den runden Knopf),
// dann das Vorschaubild für Links, zuletzt ein PNG-Symbol. Rein: liefert die absolute https-Adresse oder null.

const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag)?.[1] ?? null;
const size = (tag: string) => Number(/(\d+)x\d+/.exec(attr(tag, 'sizes') ?? '')?.[1] ?? 0);

export function findLogo(html: string, base: string): string | null {
  const links = html.match(/<link\b[^>]*>/gi) ?? [];
  const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
  const touch = links.filter((t) => /apple-touch-icon/i.test(attr(t, 'rel') ?? '')).sort((a, b) => size(b) - size(a));
  const og = metas.filter((t) => /^og:image$/i.test(attr(t, 'property') ?? ''));
  const png = links.filter((t) => /\bicon\b/i.test(attr(t, 'rel') ?? '') && /\.png(\?|$)/i.test(attr(t, 'href') ?? '')).sort((a, b) => size(b) - size(a));
  const raw = [...touch.map((t) => attr(t, 'href')), ...og.map((t) => attr(t, 'content')), ...png.map((t) => attr(t, 'href'))].find(Boolean);
  if (!raw) return null;
  try {
    const u = new URL(raw.replace(/&amp;/g, '&'), base);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch { return null; }
}
