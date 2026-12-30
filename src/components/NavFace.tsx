// Symbol und Name eines Punktes der Leiste, dahinter das ruhige Feld des offenen Bereichs (nur iPad; gleitet: src/hooks/navField.ts)
import type { NavItem } from './nav';

export function NavFace({ icon: Icon, label }: { icon: NavItem['icon']; label: string }) {
  return (
    <>
      <span className="nav-field" aria-hidden />
      <Icon size={28} />
      <span className="nav-label">{label}</span>
    </>
  );
}
