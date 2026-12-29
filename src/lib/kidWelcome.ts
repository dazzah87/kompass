// Erstes Öffnen nach dem Wechsel von Bildern zur Liste: einmal je Gerät begrüßen. Der Wechsel wird am Gerät erkannt –
// wer hier noch nie „Mein Tag“ offen hatte, bekommt keine Begrüßung (es gab für dieses Gerät keinen Wechsel).
import type { KidViewId } from '../../shared/kidView';

const key = (memberId: string) => `pk.kidView.${memberId}`;

/** Merkt sich die Ansicht und sagt, ob gerade von Bildern auf Liste gewechselt wurde */
export function firstListOpen(memberId: string, view: KidViewId): boolean {
  try {
    const before = localStorage.getItem(key(memberId));
    localStorage.setItem(key(memberId), view);
    return before === 'pictures' && view === 'list';
  } catch {
    return false; // Speicher gesperrt (privater Modus): dann eben ohne Begrüßung
  }
}
