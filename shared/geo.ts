// Karte im Termin (rein): Ortstext prüfen, Kartenkacheln (OpenStreetMap, 256 px) für einen Ausschnitt berechnen.

export interface GeoPoint {
  lat: number;
  lon: number;
}
/** Zwischenspeicher je Adresse: gefunden (lat/lon) oder nicht gefunden (null), mit Zeitpunkt */
export interface GeoHit {
  lat: number | null;
  lon: number | null;
  at: string;
}
export interface Tile {
  z: number;
  x: number;
  y: number;
  left: number;
  top: number;
}

export const TILE = 256;
export const MAP_ZOOM = 16;

/** Lohnt das Nachschlagen? Keine Links/Online-Treffen, nicht zu kurz oder lang, enthält Buchstaben. */
export function geocodable(text: string | null | undefined): string | null {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  if (t.length < 3 || t.length > 200 || !/\p{L}/u.test(t)) return null;
  if (/:\/\/|www\.|\b(zoom|teams|meet\.google|webex|skype|online|videokonferenz|telefon)\b/i.test(t)) return null;
  return t;
}

/** Schlüssel für den Zwischenspeicher: gleiche Adresse = ein Eintrag, egal wie geschrieben */
export const geoKey = (text: string) => text.replace(/\s+/g, ' ').trim().toLocaleLowerCase('de');

/** Position in Kachel-Einheiten (Web-Mercator, wie OpenStreetMap) */
export function tilePos(p: GeoPoint, z: number) {
  const n = 2 ** z;
  const lat = (Math.max(-85.0511, Math.min(85.0511, p.lat)) * Math.PI) / 180;
  return { x: ((p.lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n };
}

/** Kacheln, die einen Ausschnitt w×h (px) mit dem Punkt in der Mitte füllen; left/top relativ zum Ausschnitt */
export function tilesFor(p: GeoPoint, w: number, h: number, z = MAP_ZOOM): Tile[] {
  const n = 2 ** z;
  const c = tilePos(p, z);
  const x0 = Math.floor(c.x - w / 2 / TILE);
  const x1 = Math.floor(c.x + w / 2 / TILE);
  const y0 = Math.max(0, Math.floor(c.y - h / 2 / TILE));
  const y1 = Math.min(n - 1, Math.floor(c.y + h / 2 / TILE));
  const out: Tile[] = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      out.push({ z, x: ((x % n) + n) % n, y, left: Math.round((x - c.x) * TILE + w / 2), top: Math.round((y - c.y) * TILE + h / 2) });
    }
  }
  return out;
}

/** Gültige Kachel-Adresse? (Schutz für den Abruf am Server) */
export const validTile = (z: number, x: number, y: number) =>
  Number.isInteger(z) && Number.isInteger(x) && Number.isInteger(y) && z >= 3 && z <= 18 && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z;
