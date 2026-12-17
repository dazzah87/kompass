// Versionszeile fuer die Einstellungen: „Version 0.1 (f225630) vom 4.12.2026“ und ob App und Server zusammenpassen.

export interface Build {
  version: string;
  commit: string | null;
  date: string | null;
}

/** Kurzform: 0.1.0 → 0.1 (eine Patch-Nummer ≠ 0 bleibt stehen, z. B. 0.1.2) */
export const shortVersion = (v: string) => v.replace(/^(\d+\.\d+)\.0$/, '$1');

export function versionLabel(b: Build): string {
  const day =
    b.date && !Number.isNaN(Date.parse(b.date))
      ? ` vom ${new Date(b.date).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })}`
      : '';
  return `Version ${shortVersion(b.version)}${b.commit ? ` (${b.commit})${day}` : ''}`;
}

/** Unterschiedlicher Stand: meist alte App im Zwischenspeicher (neu laden) oder Server nicht neu gestartet (Update) */
export const mismatch = (app: Build, server: Partial<Build> | undefined) =>
  Boolean(server && ((server.version && server.version !== app.version) || (server.commit && app.commit && server.commit !== app.commit)));

/** App-Stand als kurze Angabe für den Server („0.3.0+7a15a02“, ohne Git nur „0.3.0“) */
export const appTag = (b: Build) => (b.commit ? `${b.version}+${b.commit}` : b.version);

/** Gemeldeter Stand eines Geräts zurück in Version und Commit (Datum kennt nur der Server) */
export function fromTag(tag: string): Build {
  const [version = tag, commit = null] = tag.split('+');
  return { version, commit, date: null };
}
