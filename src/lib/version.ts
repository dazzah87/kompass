// Versionszeile fuer die Einstellungen: „Version 0.1.0 · Stand f225630 vom 4.12.2026“ und ob App und Server zusammenpassen.

export interface Build { version: string; commit: string | null; date: string | null }

export function versionLabel(b: Build): string {
  const day = b.date && !Number.isNaN(Date.parse(b.date)) ? ` vom ${new Date(b.date).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' })}` : '';
  return `Version ${b.version}${b.commit ? ` · Stand ${b.commit}${day}` : ''}`;
}

/** Unterschiedlicher Stand: meist alte App im Zwischenspeicher (neu laden) oder Server nicht neu gestartet (Update) */
export const mismatch = (app: Build, server: Partial<Build> | undefined) =>
  Boolean(server && ((server.version && server.version !== app.version) || (server.commit && app.commit && server.commit !== app.commit)));
