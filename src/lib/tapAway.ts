// Tippen neben ein offenes Menü schließt nur das Menü: Freie Flächen, die auf Tippen etwas anlegen (Zeitraster), fragen hier nach,
// ob dieses Tippen gerade ein Menü geschlossen hat – sonst ginge beim Schließen des Wetters „Neuer Termin“ auf.
let away = false;

// Beim Drücken merken, nicht beim Klick: bis dahin ist das Menü schon weg. Dieser Beobachter ist früher angemeldet als der des
// Menüs (overlays.tsx), sieht es also noch.
document.addEventListener(
  'pointerdown',
  () => {
    away = document.querySelector('.popover') !== null;
  },
  { capture: true, passive: true },
);

/** Hat das laufende Tippen ein offenes Menü geschlossen? */
export const tapClosedMenu = () => away;
