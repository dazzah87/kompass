// Reiter „Anzeige“, untere Karten: „Nachts“ (Abend- und Ruhemodus + Uhrzeit, Familienfotos) und „Bildschirm“ (wachhalten, Vollbild, Uhr, Rueckkehr).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS } from '../../../shared/settings';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import {
  fullscreenSupported,
  isAwake,
  isFullscreen,
  isStandalone,
  subscribeAwake,
  toggleFullscreen,
  wakeSupported,
} from '../../lib/system';
import { idleChoices } from '../../lib/choices';
import { Reveal } from '../Reveal';
import { Switch } from '../ui';
import { AlbumSettings } from './AlbumSettings';
import { Card, ChoiceSelect, HourRange, HourSelect, Seg, SetRow } from './common';

/** Vollbild an/aus – folgt auch dem Verlassen per Wischgeste/Esc */
function useFullscreen(): [boolean, () => void] {
  const [on, setOn] = useState(isFullscreen);
  useEffect(() => {
    const f = () => setOn(isFullscreen());
    document.addEventListener('fullscreenchange', f);
    document.addEventListener('webkitfullscreenchange', f);
    return () => {
      document.removeEventListener('fullscreenchange', f);
      document.removeEventListener('webkitfullscreenchange', f);
    };
  }, []);
  return [on, () => void toggleFullscreen()];
}

const QUIET_HINT = { auto: 'Nur am Wand-iPad', on: 'Auf diesem Gerät an', off: 'Auf diesem Gerät aus' };

export function ScreenSettings() {
  const { settings: s, prefs, setPrefs, canManage } = useApp();
  const save = useSaveSettings();
  const [fs, toggleFs] = useFullscreen();
  const awake = useSyncExternalStore(subscribeAwake, isAwake);
  const q = s.display.quiet;
  const ev = s.display.evening ?? DEFAULT_SETTINGS.display.evening; // gemerkter Stand von vor dem Update
  const awakeHint = !prefs.awake
    ? 'Aus, das Gerät sperrt sich wie gewohnt'
    : !wakeSupported()
      ? 'Geht nur über https://. Sonst am iPad „Automatische Sperre“ auf „Nie“ stellen'
      : awake
        ? 'An, der Bildschirm bleibt hell'
        : 'Startet, sobald du den Bildschirm antippst';
  return (
    <>
      <Card
        title="Nachts"
        hint="Abends gedimmt und warm, nachts nur noch eine große Uhr."
        info={
          <>
            <p>
              <b>Abendmodus:</b> Das Bild wird dunkler und wärmer, alles bleibt bedienbar.
            </p>
            <p>
              <b>Ruhemodus:</b> Eine gedimmte Uhr mit dem nächsten Termin. Antippen weckt Kompass wieder auf.
            </p>
          </>
        }
      >
        <SetRow title="Abend- und Ruhemodus" hint={QUIET_HINT[prefs.quiet]}>
          <Seg
            label="Abend- und Ruhemodus"
            value={prefs.quiet}
            onChange={(quiet) => setPrefs({ quiet })}
            options={[
              ['auto', 'Auto'],
              ['on', 'An'],
              ['off', 'Aus'],
            ]}
          />
        </SetRow>
        {canManage && (
          <SetRow title="Abendmodus" family hint={`Gedimmt bis ${q.to} Uhr morgens`}>
            <span className="hour-range">
              {ev.on && (
                <>
                  ab{' '}
                  <HourSelect
                    value={ev.from}
                    min={0}
                    max={23}
                    label="Abendmodus ab"
                    onChange={(v) => save.mutate({ display: { evening: { from: v } } })}
                  />{' '}
                  Uhr
                </>
              )}
              <Switch on={ev.on} onChange={(on) => save.mutate({ display: { evening: { on } } })} label="Abendmodus" />
            </span>
          </SetRow>
        )}
        {canManage && (
          <SetRow title="Ruhezeit" family hint="Dann läuft der Ruhemodus">
            <HourRange
              label="Ruhezeit"
              from={q.from}
              to={q.to}
              onFrom={(v) => save.mutate({ display: { quiet: { from: v } } })}
              onTo={(v) => save.mutate({ display: { quiet: { to: v } } })}
            />
          </SetRow>
        )}
        {canManage && <AlbumSettings />}
      </Card>
      <Card title="Bildschirm">
        <SetRow title="Bildschirm wachhalten" hint={awakeHint}>
          <Switch on={prefs.awake} onChange={(awake) => setPrefs({ awake })} label="Bildschirm wachhalten" />
        </SetRow>
        {fullscreenSupported() && !isStandalone() && (
          <SetRow title="Vollbild" hint="Ohne Browser-Leisten">
            <Switch on={fs} onChange={toggleFs} label="Vollbild" />
          </SetRow>
        )}
        {canManage && (
          <SetRow title="Uhr mit Sekunden" family>
            <Switch on={s.display.showSeconds} onChange={(v) => save.mutate({ display: { showSeconds: v } })} label="Uhr mit Sekunden" />
          </SetRow>
        )}
        {canManage && (
          <SetRow title="Von selbst zurückspringen" family hint="Wenn niemand das Gerät berührt">
            <ChoiceSelect
              value={s.display.idleMinutes}
              choices={idleChoices(s.display.idleMinutes)}
              label="Von selbst zurückspringen"
              onChange={(v) => save.mutate({ display: { idleMinutes: v } })}
            />
          </SetRow>
        )}
        <Reveal open={canManage && s.display.idleMinutes > 0 && s.features.calendar}>
          <SetRow title="Dann erscheint" family>
            <Seg
              label="Dann erscheint"
              value={s.display.idleTarget}
              onChange={(idleTarget) => save.mutate({ display: { idleTarget } })}
              options={[
                ['start', 'Startseite'],
                ['calendar', 'Kalender'],
              ]}
            />
          </SetRow>
        </Reveal>
      </Card>
    </>
  );
}
