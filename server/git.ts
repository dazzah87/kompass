// Git-Stand (kurze Commit-Nummer + Datum) fuer Anzeige und /api/health. Ohne git-Ordner einfach null.
import { execFileSync } from 'node:child_process';

export interface GitInfo {
  commit: string | null;
  date: string | null;
}

export function gitInfo(cwd = process.cwd()): GitInfo {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%h %cI'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
    const [commit, date] = out.split(' ');
    return commit && /^[0-9a-f]{7,40}$/.test(commit) ? { commit, date: date ?? null } : { commit: null, date: null };
  } catch {
    return { commit: null, date: null };
  }
}
