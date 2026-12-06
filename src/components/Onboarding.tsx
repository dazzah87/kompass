import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Member } from '../../shared/types';
import { api } from '../api';
import { useApp } from '../ctx';
import { CalendarAccounts } from './settings/CalendarAccounts';
import { ColorPicker, EmojiPicker } from './settings/ColorPicker';
import { PhotoPicker } from './settings/PhotoPicker';
import { errMsg } from './settings/common';
import { Modal } from './ui';

/** Assistent beim ersten Login: 1) Name, Symbol, Lieblingsfarbe  2) bis zu 5 Kalender-Konten verknuepfen */
export function Onboarding({ person }: { person: Member }) {
  const { members } = useApp();
  const qc = useQueryClient();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(person.name);
  const [emoji, setEmoji] = useState(person.emoji);
  const [color, setColor] = useState(person.color);
  const profile = useMutation({
    mutationFn: () => api.saveProfile({ name, emoji, color }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['members'] }); setStep(2); },
  });
  const finish = useMutation({ mutationFn: api.finishOnboarding, onSuccess: () => qc.invalidateQueries({ queryKey: ['auth'] }) });

  return (
    <Modal title={step === 1 ? 'Willkommen! 👋' : 'Deine Kalender'} onClose={() => finish.mutate()} color={color}>
      <div className="steps"><i className="on" /><i className={step === 2 ? 'on' : ''} /></div>
      {step === 1 ? (
        <form onSubmit={(e) => { e.preventDefault(); profile.mutate(); }}>
          <p className="hint" style={{ marginTop: 0 }}>So erscheinst du auf dem Familien-Display. Alle deine Termine bekommen deine Farbe.</p>
          <div className="field"><label>Name</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} /></div>
          <div className="field"><label>Foto (optional)</label><PhotoPicker member={members.find((m) => m.id === person.id) ?? person} /></div>
          <div className="field"><label>Symbol (wenn kein Foto; „Aa“ = Anfangsbuchstabe)</label><EmojiPicker value={emoji} onChange={setEmoji} /></div>
          <div className="field"><label>Lieblingsfarbe</label><ColorPicker value={color} onChange={setColor} members={members} selfId={person.id} /></div>
          {profile.isError && <div className="note err">{errMsg(profile.error)}</div>}
          <div className="row sp"><span /><button className="btn" type="submit" disabled={!name.trim() || profile.isPending}>Weiter</button></div>
        </form>
      ) : (
        <>
          <p className="hint" style={{ marginTop: 0 }}>Verknüpfe bis zu 5 Konten (z. B. Gmail und Hotmail). Ihre Termine erscheinen gesammelt in deiner Farbe. Geht auch später unter Einstellungen → Familie.</p>
          <CalendarAccounts memberId={person.id} startOpen />
          <div className="row sp" style={{ marginTop: 14 }}>
            <button className="btn ghost" onClick={() => setStep(1)}>Zurück</button>
            <button className="btn" onClick={() => finish.mutate()}>Fertig</button>
          </div>
        </>
      )}
    </Modal>
  );
}
