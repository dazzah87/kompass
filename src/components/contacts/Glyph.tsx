// Strich-Symbole der Wichtigen Nummern (lucide) in einer Kachel in der Farbe der Kategorie (family.css .ct-tile.k-…).
import {
  Ambulance,
  Baby,
  Contact,
  Eye,
  FlaskConical,
  Flame,
  HeartPulse,
  Hospital,
  House,
  KeyRound,
  Landmark,
  Music,
  PawPrint,
  Pill,
  School,
  Shield,
  Siren,
  Smile,
  Stethoscope,
  Trophy,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { Glyph } from '../../../shared/contactGlyph';
import type { ContactKind } from '../../../shared/contacts';

const ICON: Record<Glyph, LucideIcon> = {
  siren: Siren,
  shield: Shield,
  flame: Flame,
  ambulance: Ambulance,
  flask: FlaskConical,
  pill: Pill,
  stethoscope: Stethoscope,
  heart: HeartPulse,
  smile: Smile,
  eye: Eye,
  hospital: Hospital,
  paw: PawPrint,
  school: School,
  baby: Baby,
  trophy: Trophy,
  music: Music,
  landmark: Landmark,
  house: House,
  key: KeyRound,
  wrench: Wrench,
  contact: Contact,
};

/** Nur das Symbol (Reiter, Formular) – Farbe kommt von außen (currentColor) */
export function GlyphIcon({ glyph, size = 18 }: { glyph: Glyph; size?: number }) {
  const Icon = ICON[glyph];
  return <Icon size={size} strokeWidth={2} aria-hidden />;
}

/** Symbol in getönter Kachel: Überschrift einer Kategorie, Notfall-Kachel, Kopf der Details */
export function GlyphTile({ glyph, kind, size = 'md' }: { glyph: Glyph; kind: ContactKind; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`ct-tile ${size} k-${kind}`} aria-hidden>
      <GlyphIcon glyph={glyph} size={size === 'lg' ? 28 : size === 'sm' ? 16 : 20} />
    </span>
  );
}
