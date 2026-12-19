// Design auf die Seite legen: data-theme, Farbe der Statusleiste, Familienfarbe – und für den nächsten Start merken
// (public/theme-boot.js setzt es dann schon vor dem ersten Bild).
import { useEffect } from 'react';

const THEME_META = { light: '#fbfcfb', dark: '#13232a' } as Record<string, string> & { light: string };

/** theme = wirksames Design; null, solange die Einstellungen laden (dann bleibt das aus theme-boot.js – kein Blitz) */
export function useApplyTheme(theme: string | null, familyColor: string) {
  useEffect(() => {
    if (!theme) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = ''; // ab jetzt gilt color-scheme aus theme.css
    try {
      localStorage.setItem('pk.theme', theme);
    } catch {
      /* privater Modus: dann eben nicht merken */
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_META[theme] ?? THEME_META.light);
  }, [theme]);
  // Farbe für „Alle“ (Einstellungen → Familie) ersetzt das Grau überall, wo var(--family) steht
  useEffect(() => {
    const st = document.documentElement.style;
    if (familyColor) st.setProperty('--family', familyColor);
    else st.removeProperty('--family');
  }, [familyColor]);
}
