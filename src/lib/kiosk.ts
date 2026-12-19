// Wand-iPad als Familien-Display einrichten (rein): Schritte der Anleitung und ob sie schon gezeigt wurde.
// Wege in den iPad-Einstellungen nach Apple-Hilfe (Geführter Zugriff: Bedienungshilfen; Ladegrenze: support.apple.com/118418).

export interface KioskStep {
  title: string;
  how: string;
}

export const KIOSK_STEPS: KioskStep[] = [
  {
    title: 'Vom Home-Bildschirm öffnen',
    how: 'In Safari: Teilen → „Zum Home-Bildschirm“. Danach Kompass immer über das neue Symbol starten – ohne Safari-Leisten.',
  },
  {
    title: 'Bildschirm bleibt an',
    how: 'Einstellungen → Anzeige & Helligkeit → Automatische Sperre → 2 Minuten. Tagsüber hält Kompass den Bildschirm selbst wach; nachts (Ruhemodus) darf er ausgehen und spart Akku. Tippen weckt ihn. Steht unter Kompass → Einstellungen → Anzeige bei „Bildschirm wachhalten“ nicht „An“, lieber „Nie“ wählen.',
  },
  {
    title: 'Nur Kompass – Geführter Zugriff',
    how: 'Einstellungen → Bedienungshilfen → Geführter Zugriff einschalten und einen Code festlegen. Dann in Kompass dreimal die Seitentaste (oder Home-Taste) drücken → Starten. So landen Kinder nicht in anderen Apps. Wichtig: Dort unter „Automatische Sperre“ → „Nie“ wählen – im Geführten Zugriff gilt diese eigene Sperrzeit, und das iPad geht sonst trotz Kompass aus.',
  },
  {
    title: 'Dauerstrom, Akku schonen',
    how: 'iPad dauerhaft ans Netzteil. Neuere iPads können bei 80 % aufhören zu laden: Einstellungen → Batterie → Batteriezustand (bzw. Laden) → „80 % Limit“.',
  },
  {
    title: 'Eltern-PIN festlegen',
    how: 'Am Eltern-Handy: Einstellungen → Kinder → Wand-iPad. Ohne PIN können Kinder am Wand-iPad nichts löschen oder ändern.',
  },
];

/** Gerätespeicher: Anleitung auf diesem Wand-iPad schon gesehen */
export const KIOSK_SEEN_KEY = 'pk.kioskGuide';

export function kioskSeen(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return storage?.getItem(KIOSK_SEEN_KEY) === '1';
  } catch {
    return true;
  } // kein Speicher ⇒ nicht bei jedem Start stören
}
export function markKioskSeen(storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(KIOSK_SEEN_KEY, '1');
  } catch {
    /* privat/voll: dann eben nicht merken */
  }
}
