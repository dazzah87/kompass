// Logo eines Senders auf seiner Startseite finden: das größte quadratische Symbol (App-Symbol oder PNG-Symbol, passt in den
// runden Knopf), sonst das Vorschaubild für Links. Ist es kleiner als SHARP, lohnt der Blick ins Web-App-Manifest (dort
// stehen oft 512-px-Symbole) – sonst wirkt das große Bild links im Player unscharf. Rein: nur absolute https-Adressen.

export interface LogoPick {
  url: string;
  size: number;
}
/** Ab dieser Kantenlänge (px) ist das Logo auch groß im Player scharf genug */
export const SHARP = 256;

const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag)?.[1] ?? null;
const sizeOf = (sizes: string | null | undefined, fallback: number) => Number(/(\d+)x\d+/.exec(sizes ?? '')?.[1] ?? fallback);
const abs = (raw: string | null | undefined, base: string): string | null => {
  if (!raw) return null;
  try {
    const u = new URL(raw.replace(/&amp;/g, '&'), base);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
};
const best = (picks: (LogoPick | null)[]) => picks.filter((p): p is LogoPick => !!p).sort((a, b) => b.size - a.size)[0] ?? null;

export function findLogo(html: string, base: string): LogoPick | null {
  const links = html.match(/<link\b[^>]*>/gi) ?? [];
  const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
  const pick = (t: string, fallback: number) => {
    const url = abs(attr(t, 'href'), base);
    return url ? { url, size: sizeOf(attr(t, 'sizes'), fallback) } : null;
  };
  // App-Symbole ohne Größe sind laut Apple 180 px; PNG-Symbole ohne Größe meist winzig
  const icons = best([
    ...links.filter((t) => /apple-touch-icon/i.test(attr(t, 'rel') ?? '')).map((t) => pick(t, 180)),
    ...links.filter((t) => /\bicon\b/i.test(attr(t, 'rel') ?? '') && /\.png(\?|$)/i.test(attr(t, 'href') ?? '')).map((t) => pick(t, 0)),
  ]);
  if (icons && icons.size > 0) return icons;
  const og = metas.find((t) => /^og:image$/i.test(attr(t, 'property') ?? ''));
  const ogUrl = og ? abs(attr(og, 'content'), base) : null;
  return ogUrl ? { url: ogUrl, size: 0 } : icons;
}

/** Adresse des Web-App-Manifests der Seite */
export const findManifest = (html: string, base: string): string | null =>
  abs(attr((html.match(/<link\b[^>]*>/gi) ?? []).find((t) => /^manifest$/i.test(attr(t, 'rel') ?? '')) ?? '', 'href'), base);

/** Größtes PNG-Symbol aus einem Manifest (nicht „monochrome“, das ist nur eine Maske) */
export function manifestLogo(json: unknown, base: string): LogoPick | null {
  const icons = (json as { icons?: unknown } | null)?.icons;
  if (!Array.isArray(icons)) return null;
  return best(
    icons.slice(0, 50).map((i: { src?: unknown; sizes?: unknown; type?: unknown; purpose?: unknown }) => {
      if (typeof i?.src !== 'string' || /monochrome/.test(String(i.purpose ?? ''))) return null;
      if (i.type !== undefined ? i.type !== 'image/png' : !/\.png(\?|$)/i.test(i.src)) return null;
      const url = abs(i.src, base);
      return url ? { url, size: sizeOf(typeof i.sizes === 'string' ? i.sizes : null, 0) } : null;
    }),
  );
}
