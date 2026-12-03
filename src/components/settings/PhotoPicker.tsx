import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Trash2 } from 'lucide-react';
import type { Member } from '../../../shared/types';
import { api } from '../../api';
import { preparePhoto } from '../../lib/photo';
import { Avatar } from '../ui';
import { errMsg } from './common';

/** Foto aufnehmen/auswaehlen (iPhone/iPad: Kamera oder Mediathek), zuschneiden, hochladen. */
export function PhotoPicker({ member }: { member: Member }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr('');
    try { await fn(); await qc.invalidateQueries({ queryKey: ['members'] }); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  };
  const onFile = (f?: File) => f && run(async () => api.uploadPhoto(member.id, await preparePhoto(f)));

  return (
    <div className="row">
      <Avatar member={member} size={64} />
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <button type="button" className="btn ghost sm" disabled={busy} onClick={() => input.current?.click()}>
        <Camera size={16} /> {member.photo ? 'Foto ändern' : 'Foto wählen'}
      </button>
      {member.photo && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(() => api.deletePhoto(member.id))}><Trash2 size={15} /> Entfernen</button>}
      {err && <span className="hint err-text">{err}</span>}
    </div>
  );
}
