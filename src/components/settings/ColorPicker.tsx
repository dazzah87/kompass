import { PASTELS, type Member } from '../../../shared/types';
import { Avatar, cssVars } from '../ui';

/** 10 Personenfarben; bereits vergebene Farben zeigen das Bild der Person (Foto, sonst Symbol). */
export function ColorPicker({
  value,
  onChange,
  members,
  selfId,
}: {
  value: string;
  onChange: (hex: string) => void;
  members: Member[];
  selfId?: string | null;
}) {
  return (
    <div className="colors" role="radiogroup" aria-label="Farbe">
      {PASTELS.map((p) => {
        const owner = members.find((m) => m.id !== selfId && m.color.toLowerCase() === p.hex);
        return (
          <button
            key={p.hex}
            type="button"
            role="radio"
            aria-checked={value.toLowerCase() === p.hex}
            aria-label={p.name}
            className={`color-opt press${value.toLowerCase() === p.hex ? ' on' : ''}`}
            style={cssVars({ '--c': p.hex })}
            onClick={() => onChange(p.hex)}
            title={owner ? `${p.name} – schon bei ${owner.name}` : p.name}
          >
            {p.name}
            {owner && (
              <span className="taken" aria-hidden>
                <Avatar member={owner} size={24} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const EMOJIS = ['🧔', '👨', '👩', '👩‍🦱', '🧑', '👧', '👦', '🧒', '👶', '👵', '👴', '🐻', '🦊', '🐱', '🌸', '⚽'];

/** `photo`: Person hat ein Foto ⇒ das Symbol wird nicht angezeigt, also auch nicht als gewählt umrandet (bleibt gespeichert) */
export function EmojiPicker({ value, onChange, photo = false }: { value: string; onChange: (e: string) => void; photo?: boolean }) {
  const on = (v: string) => !photo && value === v;
  // Ersatz-Symbol (Tier, `shared/initial.ts`) nicht in der Auswahl ⇒ hinten anhängen, damit es als gewählt erscheint
  const list = !value || EMOJIS.includes(value) ? EMOJIS : [...EMOJIS, value];
  return (
    <div className="emojis">
      {list.map((e) => (
        <button key={e} type="button" className={on(e) ? 'on' : ''} onClick={() => onChange(e)} aria-label={e}>
          {e}
        </button>
      ))}
    </div>
  );
}
