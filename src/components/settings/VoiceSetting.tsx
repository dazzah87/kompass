// „Mein Tag“ → Vorlesestimme: Eva (auf dem Kompass-Rechner) oder eine Online-Stimme von Microsoft (shared/voices.ts),
// mit Probehören. Online-Stimmen schicken den vorgelesenen Text an Microsoft – das sagt der Hinweis offen.
import { Volume2 } from 'lucide-react';
import { VOICES, voiceSample, type VoiceId } from '../../../shared/voices';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { speak } from '../../lib/speak';
import { SetRow } from './common';

export function VoiceSetting() {
  const { settings } = useApp();
  const save = useSaveSettings();
  const voice = settings.todos.voice;
  const online = VOICES.find((v) => v.id === voice)?.online;
  const hint = online
    ? 'Klingt natürlicher. Der vorgelesene Text (mit Vornamen) geht dafür an Microsoft. Ohne Internet liest Eva.'
    : 'Eva liest auf dem Kompass-Rechner vor, nichts geht nach draußen. Natürlicher klingen die Microsoft-Stimmen.';
  return (
    <SetRow title="Vorlesestimme" hint={hint}>
      <div className="u-flex u-gap-5">
        <select className="inline-input" value={voice} aria-label="Vorlesestimme" onChange={(e) => save.mutate({ todos: { voice: e.target.value as VoiceId } })}>
          {VOICES.map((v) => <option key={v.id} value={v.id}>{v.online ? `${v.label} (Microsoft)` : `${v.label} (ohne Internet)`}</option>)}
        </select>
        <button type="button" className="btn ghost icon" aria-label="Probehören" disabled={save.isPending} onClick={() => speak(voiceSample(voice))}><Volume2 size={24} /></button>
      </div>
    </SetRow>
  );
}
