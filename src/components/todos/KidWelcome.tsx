// Begrüßung in der neuen Liste: was mit den Bildern gesammelt wurde, dann geht es weiter.
import { rankFor } from '../../../shared/ranks';
import { starsSay } from '../../../shared/kidSay';

export function KidWelcome({ total, ranks, onDone }: { total: number; ranks: boolean; onDone: () => void }) {
  const { rank } = rankFor(total);
  return (
    <div className="kid-welcome" role="status">
      <span className="pic" aria-hidden>
        {ranks ? rank.icon : '⭐'}
      </span>
      <div className="grow">
        <b>Das ist jetzt deine Liste</b>
        <p>
          {total > 0 && `Du hast ${starsSay(total, true)} gesammelt${ranks ? ` und bist ${rank.name}` : ''}. `}Ab jetzt zählt, was du in der
          ganzen Woche schaffst.
        </p>
      </div>
      <button className="btn primary" onClick={onDone}>
        Los geht’s
      </button>
    </div>
  );
}
