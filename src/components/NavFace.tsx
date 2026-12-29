// Symbol und Name eines Punktes der Leiste. Die zweite Fassung (.nav-on) trägt die Farbe auf der Lasche und ist nur zu sehen,
// während die Lasche über den Punkt fährt; ihr Text steht im Stil (data-label), damit ihn niemand doppelt vorliest oder findet.
import type { NavItem } from './nav';

export function NavFace({ icon: Icon, label }: { icon: NavItem['icon']; label: string }) {
  return (
    <>
      <Icon size={28} />
      <span className="nav-label">{label}</span>
      <span className="nav-on" aria-hidden>
        <Icon size={28} />
        <span className="nav-label" data-label={label} />
      </span>
    </>
  );
}
