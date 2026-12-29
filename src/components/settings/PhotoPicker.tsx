import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Trash2 } from 'lucide-react';
import type { Crop } from '../../../shared/image';
import type { Member } from '../../../shared/types';
import { api } from '../../api';
import { PhotoError, cropPhoto, loadPhoto, type LoadedPhoto } from '../../lib/photo';
import { Avatar } from '../ui';
import { errMsg } from '../../lib/mutationErrors';
import { PhotoCropper } from './PhotoCropper';

/** Foto aufnehmen/auswaehlen (iPhone/iPad: Kamera oder Mediathek), Ausschnitt waehlen, verkleinert hochladen. */
export function PhotoPicker({ member }: { member: Member }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [photo, setPhoto] = useState<LoadedPhoto | null>(null);
  const run = async (fn: () => Promise<unknown>, refresh = true) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      if (refresh) await qc.invalidateQueries({ queryKey: ['members'] });
    } catch (e) {
      setErr(e instanceof PhotoError ? e.message : errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const onFile = (f?: File) => f && run(async () => setPhoto(await loadPhoto(f)), false);
  const close = () => {
    photo?.close();
    setPhoto(null);
  };
  const save = (c: Crop) => {
    const p = photo!;
    setPhoto(null);
    void run(async () => {
      try {
        await api.uploadPhoto(member.id, await cropPhoto(p.img, c));
      } finally {
        p.close();
      }
    });
  };

  return (
    <div className="row">
      <Avatar member={member} size={64} />
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void onFile(e.target.files?.[0]); // Fehler zeigt run() selbst
          e.target.value = '';
        }}
      />
      <button type="button" className="btn ghost sm" disabled={busy} onClick={() => input.current?.click()}>
        <Camera size={16} /> {busy ? 'Einen Moment …' : member.photo ? 'Foto ändern' : 'Foto wählen'}
      </button>
      {member.photo && (
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(() => api.deletePhoto(member.id))}>
          <Trash2 size={16} /> Entfernen
        </button>
      )}
      {err && (
        <span className="hint err-text" role="alert">
          {err}
        </span>
      )}
      {photo && <PhotoCropper photo={photo} onDone={save} onCancel={close} />}
    </div>
  );
}
