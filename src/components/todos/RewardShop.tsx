// Belohnungen einlösen (Kind, in „Mein Tag“): große Bildkarten mit Preis; was noch zu teuer ist, zeigt „noch N ⭐“.
// Einlösen ohne Rückfrage – mit „Rückgängig“ (vertippt); Eltern sehen es unter Einstellungen → Kinder und haken es ab.
import { familyApi } from '../../apiFamily';
import type { Member } from '../../../shared/types';
import { useApp } from '../../ctx';
import { REWARD_KEYS, useFamilyMutation, useRewards, useTapGuard } from '../../hooks';
import { Modal } from '../ui';
import { missingText, redeemedText } from '../../../shared/kidSay';
import { canSpeak, speak } from '../../addons/tts/speak';

const say = (text: string) => {
  if (canSpeak()) speak(text);
};

export function RewardShop({ member, spendable, onClose }: { member: Member; spendable: number; onClose: () => void }) {
  const { toast } = useApp();
  const data = useRewards().data;
  const redeem = useFamilyMutation(familyApi.redeem, REWARD_KEYS);
  const undo = useFamilyMutation(familyApi.undoRedeem, REWARD_KEYS);
  const rewards = [...(data?.rewards ?? [])].sort((a, b) => a.cost - b.cost);
  const waiting = (data?.redemptions ?? []).filter((r) => r.memberId === member.id && !r.doneAt);
  // Doppel-Tipp: nur ein Einlösen gleichzeitig (sonst zweimal eingelöst, wenn die Sterne reichen)
  const guard = useTapGuard();
  const take = (id: string) =>
    guard.take('redeem') &&
    redeem.mutate([id, member.id], {
      onSuccess: (r) => {
        toast({ text: `${r.icon} ${r.title} eingelöst – sag den Eltern Bescheid!`, undo: () => undo.mutate([r.id]) });
        say(redeemedText(r.title));
      },
      onSettled: () => guard.release('redeem'),
    });
  return (
    <Modal title="Belohnungen" onClose={onClose} color={member.color}>
      <div className="reward-head">
        <span className="reward-balance" aria-label={`${spendable} Sterne zum Einlösen`}>
          ⭐ {spendable}
        </span>
        <span className="hint">zum Einlösen</span>
      </div>
      {!rewards.length && <p className="hint">Noch keine Belohnungen – Eltern legen sie in den Einstellungen fest.</p>}
      <div className="reward-grid">
        {rewards.map((r) => {
          const missing = r.cost - spendable;
          return (
            // Noch zu teuer: nicht stumm ausgegraut – Antippen sagt, wie viele Sterne fehlen
            <button
              key={r.id}
              type="button"
              className="reward-card press"
              aria-disabled={missing > 0}
              disabled={redeem.isPending}
              onClick={() => (missing > 0 ? say(missingText(r.title, missing)) : take(r.id))}
              aria-label={`${r.title}, ${r.cost} Sterne${missing > 0 ? `, noch ${missing} Sterne` : ''}`}
            >
              <span className="pic" aria-hidden>
                {r.icon}
              </span>
              <span>{r.title}</span>
              <span className="cost">{r.cost} ⭐</span>
              {missing > 0 && <span className="need">noch {missing} ⭐</span>}
            </button>
          );
        })}
      </div>
      {waiting.length > 0 && (
        <div className="reward-pending">
          {waiting.map((r) => (
            <div key={r.id} className="note">
              {r.icon} {r.title} – wartet auf die Eltern
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
