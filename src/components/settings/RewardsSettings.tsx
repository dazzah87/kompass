// Belohnungen (Eltern): festlegen, was wie viele Sterne kostet (mit Vorgaben); Eingelöstes erfüllen oder zurücknehmen.
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { REWARD_PRESETS, type Reward } from '../../../shared/rewards';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { REWARD_KEYS, useFamilyMutation, useRewards } from '../../hooks';
import { Card } from './common';

function RewardRow({ r }: { r: Reward }) {
  const { toast } = useApp();
  const update = useFamilyMutation(familyApi.updateReward, REWARD_KEYS);
  const add = useFamilyMutation(familyApi.addReward, REWARD_KEYS);
  const del = useFamilyMutation(familyApi.deleteReward, REWARD_KEYS);
  const set = (p: Partial<Reward>) => update.mutate([r.id, { title: r.title, icon: r.icon, cost: r.cost, ...p }]);
  const remove = () =>
    del.mutate([r.id], {
      onSuccess: () => toast({ text: `„${r.title}“ gelöscht`, undo: () => add.mutate([{ title: r.title, icon: r.icon, cost: r.cost }]) }),
    });
  return (
    <div className="reward-row">
      <input
        className="icon-in"
        defaultValue={r.icon}
        maxLength={8}
        aria-label={`Symbol für ${r.title}`}
        onBlur={(e) => e.target.value !== r.icon && set({ icon: e.target.value })}
      />
      <input
        className="grow"
        defaultValue={r.title}
        maxLength={60}
        aria-label="Belohnung"
        onBlur={(e) => e.target.value.trim() && e.target.value !== r.title && set({ title: e.target.value })}
      />
      <input
        className="cost-in"
        type="number"
        min={1}
        max={2000}
        defaultValue={r.cost}
        aria-label={`Sterne für ${r.title}`}
        onBlur={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n !== r.cost) set({ cost: n });
        }}
      />
      <span aria-hidden>⭐</span>
      <button type="button" className="icon-btn press" onClick={remove} aria-label={`„${r.title}“ löschen`}>
        <Trash2 size={20} />
      </button>
    </div>
  );
}

export function RewardsSettings() {
  const { members } = useApp();
  const data = useRewards().data;
  const add = useFamilyMutation(familyApi.addReward, REWARD_KEYS);
  const fulfill = useFamilyMutation(familyApi.fulfill, REWARD_KEYS);
  const undo = useFamilyMutation(familyApi.undoRedeem, REWARD_KEYS);
  const rewards = data?.rewards ?? [];
  const presets = REWARD_PRESETS.filter((p) => !rewards.some((r) => r.title === p.title));
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '–';
  const open = (data?.redemptions ?? []).filter((r) => !r.doneAt);
  const done = (data?.redemptions ?? []).filter((r) => r.doneAt).slice(0, 5);
  return (
    <Card title="Belohnungen" hint="Kinder lösen ihre Sterne in „Mein Tag“ ein. Für die Stufen zählen sie weiter.">
      {rewards.map((r) => (
        <RewardRow key={r.id} r={r} />
      ))}
      {!rewards.length && <p className="hint">Noch keine Belohnungen. Tippt auf einen Vorschlag oder legt eine eigene an.</p>}
      <div className="presets">
        <button type="button" className="btn sm" onClick={() => add.mutate([{ title: 'Neue Belohnung', icon: '🎁', cost: 20 }])}>
          <Plus size={16} /> Eigene Belohnung
        </button>
        {presets.map((p) => (
          <button
            key={p.title}
            type="button"
            className="btn ghost sm"
            onClick={() => add.mutate([p])}
            aria-label={`Vorschlag übernehmen: ${p.title}`}
          >
            {p.icon} {p.title} · {p.cost} ⭐
          </button>
        ))}
      </div>
      {(open.length > 0 || done.length > 0) && <h3 className="u-mt-8 u-mb-3 u-fs-md">Eingelöst</h3>}
      {[...open, ...done].map((r) => (
        <div key={r.id} className="reward-row" style={r.doneAt ? { opacity: 0.55 } : undefined}>
          <span className="grow">
            {r.icon} <b>{r.title}</b> · {name(r.memberId)} ·{' '}
            {new Date(r.at).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}
            {r.doneAt ? ' · erfüllt' : ''}
          </span>
          {!r.doneAt && (
            <button type="button" className="btn sm" onClick={() => fulfill.mutate([r.id, true])}>
              <Check size={16} /> Erfüllt
            </button>
          )}
          <button
            type="button"
            className="icon-btn press"
            onClick={() => undo.mutate([r.id])}
            aria-label={`„${r.title}“ zurücknehmen (Sterne zurück)`}
          >
            <RotateCcw size={20} />
          </button>
        </div>
      ))}
    </Card>
  );
}
