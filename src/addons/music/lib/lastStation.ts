// Zuletzt gehörter Sender je Gerät: Solange nichts läuft, zeigt der Player ihn an – ein Tipp startet ihn wieder.
import { stationById, type Station, type StationId } from '../../../../shared/addons/music/home';

const KEY = 'pk.lastStation';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const local = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage);

/** Nur Sender, die es (noch) gibt – ein entfernter Sender wird nicht mehr angeboten */
export function lastStation(store: Store | null = local()): Station | undefined {
  try {
    return stationById(store?.getItem(KEY));
  } catch {
    return undefined; // privater Modus
  }
}

export function rememberStation(id: StationId, store: Store | null = local()) {
  try {
    store?.setItem(KEY, id);
  } catch {
    /* privater Modus: dann eben ohne */
  }
}
