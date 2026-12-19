import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Check, ZoomIn, ZoomOut } from 'lucide-react';
import { MAX_ZOOM, clampCrop, type Crop } from '../../../shared/image';
import type { LoadedPhoto } from '../../lib/photo';
import { Modal, cssVars } from '../ui';

/** Ausschnitt waehlen: Bild im Kreis verschieben (Finger/Maus/Pfeiltasten), mit dem Regler vergroessern. */
export function PhotoCropper({ photo, onDone, onCancel }: { photo: LoadedPhoto; onDone: (c: Crop) => void; onCancel: () => void }) {
  const { naturalWidth: w, naturalHeight: h } = photo.img;
  const [crop, setCrop] = useState<Crop>(() => clampCrop(w, h, { cx: w / 2, cy: h / 2, zoom: 1 }));
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const side = Math.min(w, h) / crop.zoom; // sichtbares Quadrat in Bildpixeln
  const update = (c: Partial<Crop>) => setCrop((o) => clampCrop(w, h, { ...o, ...c }));
  const moveBy = (dx: number, dy: number) => setCrop((o) => clampCrop(w, h, { ...o, cx: o.cx + dx, cy: o.cy + dy }));
  const pxToImage = () => side / (stage.current?.clientWidth || 1);

  const down = (e: PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    const k = pxToImage();
    moveBy(-(e.clientX - drag.current.x) * k, -(e.clientY - drag.current.y) * k);
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const up = () => {
    drag.current = null;
  };
  const key = (e: KeyboardEvent) => {
    const step = side / 20;
    const by: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = by[e.key];
    if (d) {
      e.preventDefault();
      moveBy(d[0], d[1]);
    }
    if (e.key === '+') update({ zoom: crop.zoom + 0.25 });
    if (e.key === '-') update({ zoom: crop.zoom - 0.25 });
  };

  return (
    <Modal title="Foto zuschneiden" onClose={onCancel}>
      <p className="hint u-mt-n4">Bild mit dem Finger verschieben, mit dem Regler näher heranholen.</p>
      <div
        ref={stage}
        className="crop-stage"
        role="img"
        aria-label="Ausschnitt verschieben (Pfeiltasten)"
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
      >
        <img
          src={photo.url}
          alt=""
          draggable={false}
          style={cssVars({
            width: `${(w / side) * 100}%`,
            left: `${(0.5 - crop.cx / side) * 100}%`,
            top: `${(0.5 - crop.cy / side) * 100}%`,
          })}
        />
      </div>
      <div className="row crop-zoom">
        <ZoomOut size={20} aria-hidden />
        <input
          type="range"
          className="grow"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          aria-label="Vergrößern"
          onChange={(e) => update({ zoom: Number(e.target.value) })}
        />
        <ZoomIn size={20} aria-hidden />
      </div>
      <div className="row u-jc-end">
        <button type="button" className="btn ghost" onClick={onCancel}>
          Abbrechen
        </button>
        <button type="button" className="btn" onClick={() => onDone(crop)}>
          <Check size={20} /> Übernehmen
        </button>
      </div>
    </Modal>
  );
}
