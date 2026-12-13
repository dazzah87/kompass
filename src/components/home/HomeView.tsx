// Bereich „HomeKit“: Radio auf diesem Gerät (per AirPlay auf Boxen) und daneben, was heute ansteht.
import { DayCard } from './DayCard';
import { NowPlaying } from './NowPlaying';
import '../../styles/home.css';

export function HomeView() {
  return (
    <div className="home">
      <div className="home-grid">
        <NowPlaying />
        <DayCard />
      </div>
    </div>
  );
}
