// Hinweis aufs Weiterscrollen: unten ausblenden, solange darunter noch etwas verborgen ist.

/** Liegt unter dem sichtbaren Teil noch Inhalt? (1 px Spielraum: Safari rundet Bruchteile) */
export const hasMoreBelow = (scrollTop: number, clientHeight: number, scrollHeight: number) =>
  scrollHeight - clientHeight - scrollTop > 1;
