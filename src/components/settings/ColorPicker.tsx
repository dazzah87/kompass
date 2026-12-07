import { initialsOf } from '../../../shared/initial';
import { PASTELS, type Member } from '../../../shared/types';
import { cssVars } from '../ui';

/** 10 Personenfarben; bereits vergebene Farben zeigen das Emoji der Person. */
export function ColorPicker({ value, onChange, members, selfId }: { value: string; onChange: (hex: string) => void; members: Member[]; selfId?: string | null }) {
  return (
    <div className="colors" role="radiogroup" aria-label="Farbe">
      {PASTELS.map((p) => {
        const owner = members.find((m) => m.id !== selfId && m.color.toLowerCase() === p.hex);
        return (
          <button key={p.hex} type="button" role="radio" aria-checked={value.toLowerCase() === p.hex} aria-label={p.name}
            className={`color-opt press${value.toLowerCase() === p.hex ? ' on' : ''}`} style={cssVars({ '--c': p.hex })} onClick={() => onChange(p.hex)}
            title={owner ? `${p.name} – schon bei ${owner.name}` : p.name}>
            {p.name}
            {owner && <span className="taken">{owner.emoji || initialsOf(members).get(owner.id)}</span>}
          </button>
        );
      })}
    </div>
  );
}

export const EMOJIS = ['🧔', '👨', '👩', '👩‍🦱', '🧑', '👧', '👦', '🧒', '👶', '👵', '👴', '🐻', '🦊', '🐱', '🌸', '⚽'];

export function EmojiPicker({ value, onChange }: { value: string; onChange: (e: string) => void }) {
  return (
    <div className="emojis">
      {/* kein Symbol: Anfangsbuchstabe auf der Personenfarbe */}
      <button type="button" className={`initial-opt${value === '' ? ' on' : ''}`} onClick={() => onChange('')} aria-label="Anfangsbuchstabe" title="Anfangsbuchstabe">Aa</button>
      {EMOJIS.map((e) => <button key={e} type="button" className={value === e ? 'on' : ''} onClick={() => onChange(e)} aria-label={e}>{e}</button>)}
    </div>
  );
}
