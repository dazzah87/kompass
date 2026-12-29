// Eltern-PIN eingeben (Wand-iPad): Ziffern jedes Mal anders angeordnet, große Tasten. Richtig ⇒ 2 Min. Eltern-Modus.
import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { shuffledDigits } from '../../shared/pin';
import { ApiError } from '../api';
import { familyApi } from '../apiFamily';
import { Modal } from './ui';

export function PinDialog({ onDone }: { onDone: (until: number | null) => void }) {
  const [keys] = useState(() => shuffledDigits());
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [wrong, setWrong] = useState(false); // PIN falsch ⇒ die Punkte wackeln (nicht bei Störung oder Sperre)
  const [busy, setBusy] = useState(false);
  const press = (d: string) => {
    setErr('');
    setWrong(false);
    setPin((p) => (p.length < 6 ? p + d : p));
  };
  const submit = async () => {
    if (pin.length < 4 || busy) return;
    setBusy(true);
    try {
      onDone(Date.now() + (await familyApi.unlock(pin)).left);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : 'PIN konnte nicht geprüft werden. Bitte noch einmal eingeben.');
      setWrong(e instanceof ApiError && e.status === 401);
      setPin('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Eltern-PIN" onClose={() => onDone(null)}>
      <p className="hint pin-hint">
        <Lock size={16} /> Nur für Eltern – damit nichts aus Versehen gelöscht oder geändert wird.
      </p>
      <div className={`pin-dots${wrong ? ' wrong' : ''}`} aria-label={`${pin.length} Ziffern eingegeben`}>
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={i < pin.length ? 'on' : i < 4 ? 'req' : ''} />
        ))}
      </div>
      {err && (
        <div className="note err" role="alert">
          {err}
        </div>
      )}
      <div className="pin-pad">
        {keys.slice(0, 9).map((d) => (
          <button key={d} type="button" className="press" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button type="button" className="press pin-del" onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Löschen">
          <Delete size={24} />
        </button>
        <button type="button" className="press" onClick={() => press(keys[9]!)}>
          {keys[9]}
        </button>
        <button type="button" className="press pin-ok" disabled={pin.length < 4 || busy} onClick={() => void submit()}>
          OK
        </button>
      </div>
    </Modal>
  );
}
