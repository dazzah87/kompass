// Familienfotos im Ruhemodus: ruhige Diashow, jedes Foto eine Minute, sanft eingeblendet und gedimmt (shared/album.ts).
import { useState } from 'react';
import { differenceInCalendarDays } from 'date-fns';
import { slideIndex } from '../../shared/album';
import { albumUrl } from '../lib/photo';

export function QuietPhotos({ ids, now }: { ids: string[]; now: Date }) {
  const [since] = useState(() => Date.now());
  // jede Nacht an anderer Stelle beginnen, damit nicht immer dasselbe Foto den Abend eröffnet
  const i = slideIndex(ids.length, differenceInCalendarDays(now, new Date(2024, 0, 1)), +now - since);
  const id = ids[i];
  if (!id) return null;
  const next = ids[(i + 1) % ids.length];
  return (
    <>
      {/* key: neues Foto = neues Bild ⇒ blendet erneut ein; kein Ruckeln durch Austausch der Quelle */}
      <img key={id} className="quiet-photo" src={albumUrl(id)} alt="" decoding="async" data-testid="quiet-photo" />
      {/* nächstes schon laden, damit es beim Wechsel sofort da ist */}
      {next && next !== id && <img className="quiet-preload" src={albumUrl(next)} alt="" aria-hidden="true" />}
    </>
  );
}
