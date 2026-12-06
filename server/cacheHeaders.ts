// Wie lange Browser die Dateien der Oberfläche (dist/) behalten dürfen.
// Dateien unter /assets/ tragen einen Prüfwert im Namen (index-C6sINDSY.js) – jede neue Version hat neue Namen,
// also dürfen sie ewig im Zwischenspeicher bleiben. Alles andere (index.html, sw.js, Icons, Manifest) heißt immer
// gleich: der Browser muss bei jedem Laden nachfragen, ob es neu ist – sonst zeigt er nach einem Update alte Grafiken.
export const IMMUTABLE = 'public, max-age=31536000, immutable';
export const REVALIDATE = 'no-cache';

export const staticCacheControl = (path: string) => (/^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.\w+$/.test(path) ? IMMUTABLE : REVALIDATE);
