// Reiter „Kinder“: alles, was die Kinder betrifft, an einem Ort – Wand-iPad (Eltern-PIN), „Mein Tag“ mit Stufen,
// Countdown und Belohnungen, Stundenpläne (nur, wenn unter Funktionen an). Unteroptionen von „Mein Tag“ erscheinen nur, wenn es an ist;
// „Mein Tag“ selbst nur, wenn die Aufgaben an sind (baut auf ihnen auf).
import { kidDayOn } from '../../../shared/features';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { Switch } from '../ui';
import { Card, SetRow } from './common';
import { RewardsSettings } from './RewardsSettings';
import { SchoolSettings } from './SchoolSettings';
import { SettledSettings } from './SettledSettings';
import { StarsSettings } from './StarsSettings';
import { WallSettings } from './WallSettings';
import { KidViewSettings } from './KidViewSettings';

export function KidsSettings() {
  const { settings: s, me } = useApp();
  const save = useSaveSettings();
  const t = s.todos;
  const day = kidDayOn(s);
  return (
    <>
      {s.features.chores && (
        <Card title="„Mein Tag“" hint="Der Bereich der Kinder am Wand-iPad: Aufgaben zum Abhaken, Sterne oder Wochenziel, Vorlesen.">
          <SetRow title="„Mein Tag“ für Kinder" hint={t.kidDay ? 'An – Knopf „Mein Tag“ am Wand-iPad und bei den Aufgaben' : 'Aus'}>
            <Switch on={t.kidDay} onChange={(v) => save.mutate({ todos: { kidDay: v } })} label="Mein Tag" />
          </SetRow>
          {t.kidDay && (
            <>
              <SetRow title="Stufen" hint="Mit gesammelten Sternen befördert werden – vom Entdecker 🧭 bis zum Weltraumentdecker 🌌">
                <Switch on={t.ranks} onChange={(v) => save.mutate({ todos: { ranks: v } })} label="Stufen" />
              </SetRow>
              <SetRow
                title="Countdown für Vorfreude"
                hint="Zeigt „noch 5-mal schlafen“ bis Urlaub, Geburtstag oder Ferien (höchstens 3 Wochen voraus) – wird mit vorgelesen"
              >
                <Switch on={t.countdown} onChange={(v) => save.mutate({ todos: { countdown: v } })} label="Countdown" />
              </SetRow>
              <SetRow title="Belohnungen" hint="Sterne gegen Belohnungen eintauschen, die ihr festlegt">
                <Switch on={t.rewards} onChange={(v) => save.mutate({ todos: { rewards: v } })} label="Belohnungen" />
              </SetRow>
            </>
          )}
        </Card>
      )}
      {day && t.rewards && <RewardsSettings />}
      {day && me.role !== 'display' && <KidViewSettings />}
      {day && me.role !== 'display' && <SettledSettings />}
      {day && me.role !== 'display' && <StarsSettings />}
      {me.role !== 'display' && <WallSettings />}
      {s.features.school && <SchoolSettings />}
    </>
  );
}
