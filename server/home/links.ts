// Verbindungen im Bereich „Home“ (Sonos, Home Connect) lesen und setzen. Verschlüsselt gespeichert: server/home/sealHome.ts.
import type { HomeProvider } from '../../shared/home.ts';
import type { HomeLink, HomeLinks } from '../schema.ts';
import { getDb } from '../store.ts';

const KEYS = { sonos: 'sonos', homeconnect: 'homeConnect' } as const satisfies Record<HomeProvider, keyof HomeLinks>;

export const linkOf = (p: HomeProvider): HomeLink | null => getDb().home[KEYS[p]];
export function setLink(p: HomeProvider, link: HomeLink | null) { getDb().home[KEYS[p]] = link; }
