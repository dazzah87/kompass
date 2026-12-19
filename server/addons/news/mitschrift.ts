// „Kurz gemeldet“: Mitschrift zum Nachschärfen – je Tag eine Datei (JSON-Zeilen) in <DATA_DIR>/mitschrift/ (nicht in
// der Sicherung; dort, weil der Dienst unter Linux nur in DATA_DIR schreiben darf): was beim Nachrichtensender erkannt wurde, die ähnlichsten Meldungen mit ihren Werten und die
// Entscheidung, dazu die Meldungslisten, wenn sie sich ändern. Nur öffentlicher Radiotext und Meldungen (Überschrift mit
// Kurztext), nichts aus der Familie. Dateien älter als 7 Tage fallen weg. Abholen: als Admin GET /api/home/mitschrift (docs/HOME.md).
import { appendFile, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { today as localToday } from '../../config.ts';
import { messageOf } from '../../errorKind.ts';

const KEEP_DAYS = 7;
const LOG_EVERY_MS = 3_600_000;
const FILE = /^mitschrift-(\d{4}-\d{2}-\d{2})\.jsonl$/;

export type MitschriftLine =
  | {
      t: 'sense';
      at: string;
      /** Beginn des Themas; `kind`: zuletzt Gehörtes (~20 s) oder der Beitrag bis jetzt */
      start: string;
      kind: 'jetzt' | 'beitrag';
      topic: string;
      text: string;
      top: { title: string; score: number }[];
      lead: number | null;
      pick: string | null;
    }
  | { t: 'news'; at: string; items: { title: string; text: string | null; source: string; at: string | null }[] };

export function createMitschrift(dir: string) {
  let day = '';
  let logged = -LOG_EVERY_MS;
  let chain: Promise<unknown> = Promise.resolve();

  const warn = (e: unknown) => {
    const now = Date.now();
    if (now - logged < LOG_EVERY_MS) return;
    logged = now;
    console.warn(`[home] Mitschrift: ${messageOf(e)}`);
  };

  /** alte Tage löschen (einmal je Tag) */
  async function tidy(today: string) {
    const cut = new Date(Date.parse(`${today}T12:00:00Z`) - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
    for (const f of await readdir(dir)) {
      const m = FILE.exec(f);
      if (m && m[1]! < cut) await rm(join(dir, f), { force: true });
    }
  }

  /** eine Zeile anhängen (der Reihe nach, Fehler höchstens einmal je Stunde gemeldet, nie an den Aufrufer) */
  function write(line: MitschriftLine, now = Date.now()) {
    const today = localToday(now);
    chain = chain
      .then(async () => {
        await mkdir(dir, { recursive: true });
        if (today !== day) {
          day = today;
          await tidy(today);
        }
        await appendFile(join(dir, `mitschrift-${today}.jsonl`), `${JSON.stringify(line)}\n`);
      })
      .catch(warn);
    return chain;
  }

  /** die letzten `days` Tage, älteste zuerst (für den Download) */
  async function read(days = 2): Promise<string> {
    await chain;
    let files: string[];
    try {
      files = (await readdir(dir)).filter((f) => FILE.test(f)).sort();
    } catch {
      return ''; // noch nichts mitgeschrieben
    }
    const parts = await Promise.all(files.slice(-days).map((f) => readFile(join(dir, f), 'utf8')));
    return parts.join('');
  }

  return { write, read };
}

const mitschrift = createMitschrift(resolve(process.env.DATA_DIR ?? './data', 'mitschrift'));
export const writeMitschrift = mitschrift.write;
export const readMitschrift = mitschrift.read;
