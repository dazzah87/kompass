// Bereich „HomeKit“: Radio auf diesem Gerät, per AirPlay auf Boxen.
import { NowPlaying } from './NowPlaying';
import '../../styles/home.css';

export function HomeView() {
  return (
    <div className="home">
      <NowPlaying />
    </div>
  );
}
