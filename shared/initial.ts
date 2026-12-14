// Gesicht einer Person (rein): Foto, sonst ihr Symbol. Ohne beides ein Tier-Symbol, das in der Familie noch frei ist –
// keine Kürzel mehr (Entscheidung 14.12.2026, `docs/ENTSCHEIDUNGEN.md`). Gleich auf allen Geräten: Reihenfolge der Personen.
import type { Member } from './types.ts';

/** Ersatz-Symbole ohne Foto und eigenes Symbol – freundlich, ohne Geschlecht oder Alter */
export const FALLBACK_EMOJIS = ['🦊', '🐻', '🐼', '🐨', '🦁', '🐯', '🐸', '🐰', '🐱', '🐶', '🦉', '🐧'] as const;

/** Ersatz-Symbol je Person ohne Foto und Symbol: das erste, das noch niemand trägt (sonst reihum) */
export function fallbackEmojis(members: Pick<Member, 'id' | 'emoji' | 'photo'>[]): Map<string, string> {
  const used = new Set(members.filter((m) => m.emoji && !m.photo).map((m) => m.emoji));
  const free = FALLBACK_EMOJIS.filter((e) => !used.has(e));
  const pool = free.length ? free : [...FALLBACK_EMOJIS];
  const out = new Map<string, string>();
  members.filter((m) => !m.photo && !m.emoji).forEach((m, i) => out.set(m.id, pool[i % pool.length]!));
  return out;
}

/** Symbol für eine neue Person: das erste Ersatz-Symbol, das in der Familie noch frei ist */
export const firstFreeEmoji = (members: Pick<Member, 'emoji'>[]) =>
  FALLBACK_EMOJIS.find((e) => !members.some((m) => m.emoji === e)) ?? FALLBACK_EMOJIS[0];

/** Kurzform für Texte („🦊 Nutzer 1“ bzw. ohne Symbol nur „Nutzer 1“). Mit Foto nur der Name: das Symbol gilt dann nicht mehr. */
export const memberLabel = (m: Pick<Member, 'emoji' | 'name'> & { photo?: Member['photo'] }) =>
  m.emoji && !m.photo ? `${m.emoji} ${m.name}` : m.name;
