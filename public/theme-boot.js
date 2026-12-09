// Design vor dem ersten Bild: das zuletzt genutzte Design dieses Geräts (src/hooks/theme.ts merkt es sich). Sonst stünde bis
// zum Laden von Login und Einstellungen das helle Design – ein heller Blitz am dunklen Wand-iPad (auch nachts bei Updates).
// Eigene Datei statt Inline-Skript: die CSP erlaubt nur Skripte vom eigenen Server (script-src 'self').
try {
  var t = localStorage.getItem('pk.theme');
  if (t && /^[a-z]+$/.test(t)) {
    document.documentElement.dataset.theme = t;
    document.documentElement.style.colorScheme = t === 'dark' ? 'dark' : 'light';
  }
} catch { /* privater Modus: dann wie bisher hell */ }
