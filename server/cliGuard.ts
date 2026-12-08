// Notfall-Werkzeuge (Passwort zurücksetzen, Sicherung zurückspielen) ändern db.json direkt. Läuft Kompass dabei,
// überschreibt er die Datei beim nächsten Speichern still mit seinem Stand – darum vorher prüfen und abbrechen.
import { connect } from 'node:net';

/** Nimmt jemand am Port an? Nur „abgewiesen“/„Adresse gibt es nicht“ heißt frei; Zeitüberschreitung gilt als belegt
 *  (ein beschäftigter Server antwortet langsam – lieber abbrechen als seine Datei überschreiben). */
const listening = (host: string, port: number) => new Promise<boolean>((done) => {
  const s = connect({ host, port });
  s.setTimeout(1500, () => { s.destroy(); done(true); });
  s.once('connect', () => { s.destroy(); done(true); });
  s.once('error', () => done(false));
});

/** HOST wie beim Dienst (server/index.ts); ohne bzw. „alle“ beide Loopback-Adressen */
export function probeHosts(host = process.env.HOST): string[] {
  return host && host !== '0.0.0.0' && host !== '::' ? [host] : ['127.0.0.1', '::1'];
}

export async function refuseIfRunning(port = process.env.PORT ?? '8787'): Promise<void> {
  const hits = await Promise.all(probeHosts().map((h) => listening(h, Number(port))));
  if (hits.some(Boolean)) {
    console.error('Kompass läuft noch – sonst würde er die Datei gleich wieder überschreiben. Erst: npm run service:stop');
    process.exit(1);
  }
}
