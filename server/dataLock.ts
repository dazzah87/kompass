// Nur ein Kompass je Datenordner: Liefen zwei Dienste auf denselben Daten (alter Mac-Dienst kommt zurück, zweiter Start
// von Hand), schrieben sie sich gegenseitig db.json kaputt – der zweite speichert schon beim Start, noch vor „Port belegt“.
// Darum vor dem Öffnen der Daten eine Sperrdatei `<DATA_DIR>/.lock` mit der eigenen Prozessnummer anlegen.
import { mkdirSync, openSync, readFileSync, unlinkSync, writeSync, closeSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Läuft der Prozess noch? Unter Linux zusätzlich: ist es Node (nach einem Neustart kann die Nummer einem fremden Prozess gehören).
 *  „Keine Berechtigung“ (EPERM) heißt nur: Der Prozess gehört einem anderen Nutzer (z. B. root nach dem Neustart) –
 *  dann ebenso nachsehen, was er ist; sonst bliebe Kompass nach einem Stromausfall dauerhaft aus. */
export function alive(
  pid: number,
  probe = (n: number) => process.kill(n, 0),
  cmdline = (n: number) => readFileSync(`/proc/${n}/cmdline`, 'utf8'),
): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    probe(pid);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EPERM') return false;
  }
  try {
    return /node/i.test(cmdline(pid));
  } catch {
    return true;
  } // kein /proc (Mac) oder nicht lesbar: Nummer genügt
}

/** Sperre nehmen; läuft schon ein Kompass auf diesen Daten, Fehler mit klarer Meldung. Eine verwaiste Sperre (Absturz,
 *  Stromausfall) wird übernommen. Rückgabe: Freigeben (beim Beenden). */
export function lockDataDir(dir: string, pid = process.pid): () => void {
  mkdirSync(resolve(dir), { recursive: true, mode: 0o700 });
  const file = join(resolve(dir), '.lock');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(file, 'wx', 0o600);
      writeSync(fd, String(pid));
      closeSync(fd);
      return () => {
        try {
          if (readFileSync(file, 'utf8').trim() === String(pid)) unlinkSync(file);
        } catch {
          /* schon weg */
        }
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      let other = NaN;
      try {
        other = Number(readFileSync(file, 'utf8').trim());
      } catch {
        /* gerade freigegeben: neuer Versuch */
      }
      if (other === pid) return () => {}; // eigene Sperre (z. B. zweiter Aufruf)
      if (alive(other)) {
        throw new Error(
          `Kompass läuft schon auf diesen Daten (Prozess ${other}, ${file}). Zwei Dienste würden sich db.json gegenseitig überschreiben – erst den anderen beenden (bash scripts/service.sh stop). Ist sicher keiner mehr aktiv: rm ${file}`,
          { cause: e },
        );
      }
      try {
        unlinkSync(file);
      } catch {
        /* ein anderer Start war schneller */
      }
    }
  }
  throw new Error(`Sperre ${file} ließ sich nicht anlegen – startet gerade ein zweiter Kompass?`);
}
