// Reiter „Kinder“ → „Wand-iPad (Kinder)“: Eltern-PIN festlegen/ändern/entfernen; ob Kinder selbst Termine/Aufgaben anlegen dürfen.
// Nur am Eltern-Gerät (nicht am Wand-iPad, auch nicht im Eltern-Modus).
import { useState } from 'react';
import { isPin } from '../../../shared/pin';
import { familyApi } from '../../apiFamily';
import { useApp } from '../../ctx';
import { useFamilyMutation, useParentMode, useSaveSettings } from '../../hooks';
import { Switch } from '../ui';
import { Card, SetRow } from './common';
import { errMsg } from '../../lib/mutationErrors';
import { KioskGuide } from '../KioskGuide';

const PIN_KEYS = [['pin']];

export function WallSettings() {
  const { settings: s, toast } = useApp();
  const save = useSaveSettings();
  const { pinSet, pinLocked } = useParentMode(true);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [guide, setGuide] = useState(false);
  const setP = useFamilyMutation(familyApi.setPin, PIN_KEYS, true);
  const remove = useFamilyMutation(familyApi.removePin, PIN_KEYS);
  const unlock = useFamilyMutation(familyApi.resetPinLock, PIN_KEYS, true);
  const submit = () => {
    if (!isPin(pin)) return setErr('Die PIN hat 4 bis 6 Ziffern');
    setP.mutate([pin], {
      onSuccess: () => {
        setPin('');
        setErr('');
        toast({ text: 'Eltern-PIN gespeichert' });
      },
      onError: (e) => setErr(errMsg(e)),
    });
  };
  return (
    <Card
      title="Wand-iPad (Kinder)"
      hint="Am Wand-iPad dürfen Kinder abhaken, „Mein Tag“ benutzen und Belohnungen einlösen. Löschen, Ändern und Einstellungen gehen dort nur mit der Eltern-PIN (danach 2 Minuten Eltern-Modus)."
    >
      <SetRow title="Eltern-PIN" hint={pinSet ? 'Festgelegt – hier ändern' : 'Noch keine – ohne PIN ist am Wand-iPad nichts davon möglich'}>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            className="pin-in"
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            placeholder="4–6 Ziffern"
            aria-label="Neue Eltern-PIN"
          />
          <button className="btn sm" type="submit">
            {pinSet ? 'Ändern' : 'Festlegen'}
          </button>
          {pinSet && (
            <button className="btn ghost sm" type="button" onClick={() => remove.mutate([])}>
              Entfernen
            </button>
          )}
        </form>
      </SetRow>
      {err && (
        <div className="note err" role="alert">
          {err}
        </div>
      )}
      {pinLocked > 0 && (
        <SetRow
          title="PIN am Wand-iPad gesperrt"
          hint={`Zu viele falsche Versuche – noch ${Math.ceil(pinLocked / 60_000)} Min. Hier lässt sie sich sofort aufheben.`}
        >
          <button
            className="btn sm"
            type="button"
            onClick={() => unlock.mutate([], { onSuccess: () => toast({ text: 'Sperre aufgehoben' }), onError: (e) => setErr(errMsg(e)) })}
          >
            Sperre aufheben
          </button>
        </SetRow>
      )}
      <SetRow
        title="Kinder dürfen anlegen"
        hint="Neue Termine und Aufgaben am Wand-iPad ohne PIN – für Kinder, die schon lesen und schreiben. Ändern und Löschen bleiben bei der PIN."
      >
        <Switch on={s.wall.kidsCreate} onChange={(v) => save.mutate({ wall: { kidsCreate: v } })} label="Kinder dürfen anlegen" />
      </SetRow>
      <SetRow title="Wand-iPad einrichten" hint="Anleitung: vom Home-Bildschirm öffnen, Bildschirm bleibt an, Geführter Zugriff, Laden">
        <button className="btn ghost sm" onClick={() => setGuide(true)}>
          Anleitung
        </button>
      </SetRow>
      {guide && <KioskGuide onClose={() => setGuide(false)} />}
    </Card>
  );
}
