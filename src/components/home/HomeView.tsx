// Bereich „HomeKit“: Radio auf diesem Gerät, per AirPlay auf Boxen; darunter, was in Plexamp läuft (nur wenn Plex verbunden).
import { NowPlaying } from './NowPlaying';
import { PlexCard } from './PlexCard';
import '../../styles/home.css';

export function HomeView() {
  return (
    <div className="home">
      <NowPlaying />
      <PlexCard />
    </div>
  );
}
