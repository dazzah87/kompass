// Testaufbau für scripts/update.sh: echte Git-Kopie in einem Temp-Ordner; npm, curl und der Dienst-Start sind nachgestellt.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = join(import.meta.dirname, 'update.sh');
const BUILD = join(import.meta.dirname, 'build.sh');
export const git = (cwd: string, ...a: string[]) =>
  execFileSync('git', a, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' },
  }).trim();
const exe = (file: string, body: string) => {
  writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(file, 0o755);
};

/** Frischer Aufbau: „GitHub“ (origin), Entwickler-Kopie und die Kopie auf dem Server (work, mit Pakete-Stand „alt“) */
export function setupUpdate() {
  const root = mkdtempSync(join(tmpdir(), 'pk-update-'));
  mkdirSync(join(root, 'bin'));
  // npm ci löscht wie das echte node_modules und legt es neu an (Stand = Commit); mit CI_FAILS scheitert es danach
  // npm ci mit MIGRATES im Stand: der neue Server hebt den Datenstand an (legt wie server/backup.ts eine Kopie an);
  // (Zeitstempel ganze Sekunde + mehr als 1 s: sonst liegt „v25“ gelegentlich vor dem Update-Beginn in ms und wird übersprungen)
  // mit CI_HANGS braucht es 2 s (Zeit, das Update abzubrechen); npm run build:ui: scheitert, wenn BUILD_FAILS im Stand liegt (oder immer: $HOME/BUILD_ALWAYS_FAILS)
  exe(
    join(root, 'bin', 'npm'),
    [
      'echo "$*" >> "$HOME/npm-calls"',
      'if [ "$1" = "ci" ]; then rm -rf node_modules; [ -f CI_HANGS ] && sleep 2; [ -f CI_FAILS ] && { echo "npm error network" >&2; exit 1; }; mkdir node_modules; git rev-parse --short HEAD > node_modules/stand; fi',
      '[ "$1" = "ci" ] && [ -f MIGRATES ] && { mkdir -p data/backups; t=$(date +%s); touch "data/backups/vor-update-v26-$(( t * 1000 + 1900 )).json" "data/backups/vor-update-v25-$(( t * 1000 + 1500 )).json"; }',
      '[ "$1 $2" = "run build:ui" ] && { [ -f BUILD_FAILS ] || [ -f "$HOME/BUILD_ALWAYS_FAILS" ]; } && { echo "Fehler beim Bauen" >&2; exit 1; }; exit 0',
    ].join('\n'),
  );
  // node server/restore-cli.ts <datei>: Zurückspielen nur mitprotokollieren
  exe(join(root, 'bin', 'node'), '[ "$1" = server/restore-cli.ts ] && { echo "$2" >> "$HOME/restored"; exit 0; }; exit 0');
  // runuser (nur als root): Bauen (… -- env …) läuft weiter und wird mit Nutzer protokolliert;
  // sonst protokolliert es Nutzer und Datei der zurückgespielten Kopie
  exe(
    join(root, 'bin', 'runuser'),
    [
      'if [ "$3 $4" = "-- env" ]; then u="$2"; shift 4; [ "$1" = -i ] && shift; while [ "${1#*=}" != "$1" ]; do shift; done; echo "$u $*" >> "$HOME/build-as"; exec "$@"; fi',
      'echo "$2 $6" >> "$HOME/restored-as"; [ ! -f "$HOME/RESTORE_FAILS" ]',
    ].join('\n'),
  );
  // Nutzer anlegen und Besitz ändern (scripts/build.sh als root): nur protokollieren
  for (const cmd of ['useradd', 'chown']) exe(join(root, 'bin', cmd), `echo "${cmd} $*" >> "$HOME/system-calls"`);
  // curl (/api/health): antwortet nicht, wenn NO_START im Stand liegt; mit SAVE_FAILS wie der Server bei voller
  // Platte (503, ok:false – curl -f gäbe dann nichts aus); sonst „gerade gestartet“
  exe(
    join(root, 'bin', 'curl'),
    `[ -f NO_START ] && exit 7; case " $* " in *" -f"*) [ -f SAVE_FAILS ] && exit 22;; esac; ok=true; [ -f SAVE_FAILS ] && ok=false; printf '{"ok":%s,"startedAt":"%s"}' "$ok" "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)"`,
  );
  git(root, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  git(root, 'clone', '-q', join(root, 'origin.git'), 'dev');
  const dev = join(root, 'dev');
  mkdirSync(join(dev, 'scripts'));
  copyFileSync(SCRIPT, join(dev, 'scripts', 'update.sh'));
  copyFileSync(BUILD, join(dev, 'scripts', 'build.sh'));
  exe(join(dev, 'scripts', 'service.sh'), 'exit 0');
  writeFileSync(join(dev, '.gitignore'), 'data/\nnode_modules/\n.update/\n');
  writeFileSync(join(dev, 'package-lock.json'), '{"stand":0}\n');
  git(dev, 'checkout', '-qb', 'main');
  git(dev, 'add', '-A');
  git(dev, 'commit', '-qm', 'start');
  git(dev, 'push', '-q', 'origin', 'main');
  git(root, 'clone', '-q', join(root, 'origin.git'), 'work');
  const work = join(root, 'work');
  mkdirSync(join(work, 'data'));
  writeFileSync(join(work, 'data', 'db.json'), '{"familie":true}');
  mkdirSync(join(work, 'node_modules'));
  writeFileSync(join(work, 'node_modules', 'stand'), 'alt\n');

  /** Neue Version im „GitHub“ (origin) – mit Datei, die einen Fehler auslöst; packages = false: Pakete unverändert */
  let n = 0;
  const publish = (flag?: string, packages = true) => {
    n++;
    if (packages) writeFileSync(join(dev, 'package-lock.json'), `{"stand":${n}}\n`);
    if (flag) writeFileSync(join(dev, flag), 'x');
    else writeFileSync(join(dev, 'ok.txt'), String(n));
    git(dev, 'add', '-A');
    git(dev, 'commit', '-qm', `neu ${flag ?? 'ok'}`);
    git(dev, 'push', '-q', 'origin', 'HEAD:main');
  };
  /** timeout: Update nach so vielen ms abbrechen (SIGTERM, wie Strg-C oder SSH weg) */
  const update = (uid = '1000', timeout?: number, dataOwner?: string, extra: Record<string, string> = {}, args: string[] = []) => {
    const r = spawnSync('bash', ['scripts/update.sh', ...args], {
      cwd: work,
      encoding: 'utf8',
      timeout,
      env: {
        ...process.env,
        PATH: `${join(root, 'bin')}:${process.env.PATH}`,
        HOME: root,
        KOMPASS_HEALTH_TRIES: '2',
        KOMPASS_HEALTH_SLEEP: '0',
        KOMPASS_TEST_UID: uid,
        KOMPASS_BUILD_USER: 'kompass-bau-test',
        KOMPASS_BUILD_HOME: join(root, 'bau'),
        KOMPASS_TEST_BUILD_UID: '99998',
        KOMPASS_TEST_ROOT_UID: String(process.getuid?.() ?? 0),
        ...(dataOwner ? { KOMPASS_TEST_DATA_OWNER: dataOwner } : {}),
        ...extra,
      },
    });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  return { root, work, publish, update };
}
