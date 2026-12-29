// Unter dem Titel in der Bühne: Interpret und Album als Knöpfe – ein Tipp öffnet sie im Regal, die Musik läuft weiter.
// Was Plex nicht zuordnet (z. B. der Interpret auf einem Sampler), steht als schlichter Text da.
import { Disc3, UserRound } from 'lucide-react';
import type { PlexKind, PlexTrack } from '../../../../shared/addons/music/plex';
import { useApp } from '../../../ctx';
import { shelfJump } from '../lib/jump';

export function TrackLinks({ track: t, onJump }: { track: PlexTrack; onJump?: () => void }) {
  const { go } = useApp();
  const part = (kind: PlexKind, name: string | null, id: string | null) => {
    if (!name) return null;
    if (!id) return <span className="home-link">{name}</span>;
    const Icon = kind === 'artist' ? UserRound : Disc3;
    return (
      <button
        type="button"
        className="btn ghost sm home-link"
        aria-label={`${kind === 'artist' ? 'Interpret' : 'Album'} öffnen: ${name}`}
        onClick={() => {
          shelfJump.to(kind, id);
          onJump?.();
          go('home'); // von der Startseite aus: „Musik“ öffnen
        }}
      >
        <Icon size={16} aria-hidden />
        <span>{name}</span>
      </button>
    );
  };
  return (
    <div className="home-links">
      {part('artist', t.artist, t.artistId)}
      {part('album', t.album, t.albumId)}
    </div>
  );
}
