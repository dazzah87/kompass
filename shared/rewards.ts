// Belohnungen (rein): Eltern legen fest, was Sterne „kosten“; Kinder lösen in „Mein Tag“ ein.
// Einlösen verbraucht Sterne nur fürs Einlösen – die Stufen zählen weiter alle je gesammelten Sterne.
import { cleanText as text } from './text.ts';

export interface Reward {
  id: string;
  title: string;
  icon: string;
  cost: number;
}
/** Eingelöst: Titel/Preis werden festgehalten (spätere Änderungen an der Belohnung ändern nichts mehr) */
export interface Redemption {
  id: string;
  memberId: string;
  rewardId: string;
  title: string;
  icon: string;
  cost: number;
  at: string;
  doneAt: string | null;
}

export const MAX_REWARDS = 30;
export const MAX_COST = 2000;
/** So lange darf das Wand-iPad ein Einlösen selbst zurücknehmen (Vertippt) – danach nur Eltern */
export const UNDO_MS = 10 * 60_000;

/** Vorgaben zum schnellen Übernehmen (Preise grob: ein Kind sammelt 2–4 Sterne am Tag).
 *  Bewusst keine Bildschirmzeit als Belohnung (S2k-Leitlinie AWMF 027-075, DGKJ) und nichts, was Schlaf kürzt –
 *  lieber gemeinsame Zeit. */
export const REWARD_PRESETS: Omit<Reward, 'id'>[] = [
  { title: 'Extra-Gutenachtgeschichte', icon: '📖', cost: 15 },
  { title: 'Eis essen', icon: '🍦', cost: 20 },
  { title: 'Gemeinsames Spiel nach Wahl', icon: '🎲', cost: 25 },
  { title: 'Lieblingsessen wünschen', icon: '🍕', cost: 40 },
  { title: 'Filmabend mit Popcorn', icon: '🎬', cost: 50 },
  { title: 'Freund/in übernachtet', icon: '⛺', cost: 80 },
  { title: 'Ausflug nach Wahl', icon: '🎡', cost: 120 },
];

/** Eingabe prüfen: Titel 1–60 Zeichen, Symbol (bis 8 Zeichen), Preis 1–2000 ganze Sterne. Fehlertext oder geprüfte Werte. */
export function parseReward(v: { title?: unknown; icon?: unknown; cost?: unknown }, prev?: Reward): Omit<Reward, 'id'> | string {
  const title = v.title !== undefined ? text(v.title, 60) : (prev?.title ?? '');
  if (!title) return 'Bitte einen Namen eingeben';
  const icon = v.icon !== undefined ? text(v.icon, 8) : (prev?.icon ?? '🎁'); // ein Emoji (auch zusammengesetzte)
  const cost = v.cost !== undefined ? v.cost : prev?.cost;
  if (typeof cost !== 'number' || !Number.isInteger(cost) || cost < 1 || cost > MAX_COST) return `Preis: 1 bis ${MAX_COST} Sterne`;
  return { title, icon: icon || '🎁', cost };
}

/** Nachricht an die Eltern-Handys, wenn ein Kind am Wand-iPad einlöst (sonst erfährt es niemand) */
export const redeemMessage = (r: Pick<Redemption, 'id' | 'icon' | 'title'>, kid: string) => ({
  title: `${r.icon} ${kid} hat eine Belohnung eingelöst`,
  body: `„${r.title}“ – in Einstellungen → Kinder abhaken, wenn erledigt`,
  url: '/#/settings',
  tag: `redeem-${r.id}`,
});

/** Sterne zum Einlösen = alle je gesammelten minus schon eingelöste */
export const spendable = (total: number, redemptions: Pick<Redemption, 'memberId' | 'cost'>[], memberId: string) =>
  Math.max(0, total - redemptions.filter((r) => r.memberId === memberId).reduce((a, r) => a + r.cost, 0));

/** Darf diese Rolle das Einlösen zurücknehmen? Eltern immer, Wand-iPad nur kurz danach (vertippt) und solange nicht erfüllt. */
export const mayUndo = (r: Pick<Redemption, 'at' | 'doneAt'>, isParent: boolean, now = Date.now()) =>
  isParent || (!r.doneAt && now - Date.parse(r.at) <= UNDO_MS);
