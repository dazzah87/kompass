/** Volle Stunden als Auswahl („07:00“) – statt Zahlen über die Tastatur einzutippen. */
export function hourOptions(min: number, max: number): [number, string][] {
  const out: [number, string][] = [];
  for (let h = Math.max(0, min); h <= Math.min(24, max); h++) out.push([h, `${String(h).padStart(2, '0')}:00`]);
  return out;
}
