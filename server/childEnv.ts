// Umgebung für Hilfsprogramme (Python: Mithören, Sinn-Vergleich, Vorlesen): nur, was sie zum Laufen brauchen.
// Die Geheimnisse des Servers aus .env (Passwort der Sicherung, Google/Microsoft-Schlüssel) gehen sie nichts an.
const KEEP = ['PATH', 'HOME', 'LANG', 'LC_ALL', 'TZ', 'TMPDIR'];

/** Der Code-Ordner ist für den Dienst nur lesbar: Python soll keine Zwischendateien (__pycache__) anlegen wollen */
export const childEnv = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(KEEP.flatMap((k) => (process.env[k] === undefined ? [] : [[k, process.env[k]]]))),
  PYTHONDONTWRITEBYTECODE: '1',
});
