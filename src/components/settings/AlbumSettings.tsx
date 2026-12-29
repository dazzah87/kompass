// Anzeige → Nachts: Familienfotos im Ruhemodus – Schalter für die Familie und die Fotos selbst (nur Eltern).
// Fotos werden in der App verkleinert (ganzes Bild, längste Seite 1600 px) und bleiben auf dem Kompass-Rechner.
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { MAX_ALBUM } from '../../../shared/album';
import { DEFAULT_SETTINGS } from '../../../shared/settings';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useSaveSettings } from '../../hooks';
import { PhotoError, albumUrl, loadPhoto, shrinkPhoto } from '../../lib/photo';
import { useUndo } from '../../useUndo';
import { Reveal } from '../Reveal';
import { Switch } from '../ui';
import { SetRow } from './common';
import { errMsg } from '../../lib/mutationErrors';

export function AlbumSettings() {
  const { settings: s } = useApp();
  const save = useSaveSettings();
  const qc = useQueryClient();
  const undo = useUndo();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const p = s.display.photos ?? DEFAULT_SETTINGS.display.photos; // gemerkter Stand von vor dem Update
  const ids = p.ids.filter((id) => !undo.hidden(`album:${id}`));
  const from = s.display.quiet.from;

  const add = async (files: File[]) => {
    const room = Math.max(0, MAX_ALBUM - p.ids.length);
    const list = files.slice(0, room);
    setErr(files.length > room ? `Höchstens ${MAX_ALBUM} Fotos – ${files.length - room} nicht übernommen.` : '');
    for (const [n, f] of list.entries()) {
      setBusy(list.length > 1 ? `Foto ${n + 1} von ${list.length} …` : 'Einen Moment …');
      try {
        const photo = await loadPhoto(f);
        try {
          qc.setQueryData(['settings'], await api.addAlbumPhoto(await shrinkPhoto(photo.img)));
        } finally {
          photo.close();
        }
      } catch (e) {
        setErr(e instanceof PhotoError ? e.message : errMsg(e));
        break;
      }
    }
    setBusy('');
  };
  const remove = (id: string) =>
    undo.later(`album:${id}`, 'Foto entfernt', async () => qc.setQueryData(['settings'], await api.deleteAlbumPhoto(id)));

  return (
    <>
      <SetRow title="Familienfotos" family hint={`Ruhige Diashow von ${from} bis ${(from + 1) % 24} Uhr, danach die Uhr`}>
        <Switch on={p.on} onChange={(on) => save.mutate({ display: { photos: { on } } })} label="Familienfotos" />
      </SetRow>
      <Reveal open={p.on}>
        <div className="album" data-testid="album">
          {ids.length > 0 && (
            <ul className="album-grid">
              {ids.map((id) => (
                <li key={id}>
                  <img src={albumUrl(id)} alt="" loading="lazy" decoding="async" />
                  <button type="button" className="album-del" aria-label="Foto entfernen" onClick={() => remove(id)}>
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void add([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
          <div className="row">
            <button
              type="button"
              className="btn ghost sm"
              disabled={!!busy || ids.length >= MAX_ALBUM}
              onClick={() => input.current?.click()}
            >
              <ImagePlus size={16} /> {busy || 'Fotos hinzufügen'}
            </button>
            <span className="hint">{ids.length ? `${ids.length} von ${MAX_ALBUM}` : 'Noch keine Fotos'} · bleiben auf eurem Server</span>
          </div>
          {err && (
            <span className="hint err-text" role="alert">
              {err}
            </span>
          )}
        </div>
      </Reveal>
    </>
  );
}
