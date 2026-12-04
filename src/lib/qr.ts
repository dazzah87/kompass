// QR-Code als SVG-Pfad (ohne innerHTML): fuer „Kompass auf dem Handy“. Kodierung: qrcode-generator (MIT, ohne Abhaengigkeiten).
import qrcode from 'qrcode-generator';

/** Ein Pfad aus 1×1-Quadraten fuer alle dunklen Module; size = Module je Seite */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { size, d };
}
