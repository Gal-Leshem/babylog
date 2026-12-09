import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// (9 Dec) ship.sh found a report with `git show | grep -q` under `pipefail`: once the test report held the logs of every
// browser test part (about 100 KB, more than a pipe's buffer), grep stopped early, git show died of SIGPIPE, the report read
// as missing and ship.sh waited forever. scripts/ship-lib.sh reads each report whole.
const LIB = join(process.cwd(), 'scripts/ship-lib.sh');
const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env, stdio: 'pipe' }).toString().trim();

/** A repository whose origin/ci-status holds, oldest first, the given reports (one commit each, as the pipeline writes them). */
function statusRepo(reports: { job: string; sha: string; ref: string; status: string; kb: number }[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'bl-ship-'));
  git(dir, 'init', '-q');
  mkdirSync(join(dir, 'reports'));
  for (const r of reports) {
    const line = 'x'.repeat(100);
    const logs = { e2e: Array.from({ length: Math.ceil((r.kb * 1024) / 110) }, () => line) };
    writeFileSync(join(dir, 'reports', `${r.job}.json`), JSON.stringify({ job: r.job, status: r.status, sha: r.sha, ref: r.ref, at: '', run: '', logs }, null, 2) + '\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', `report: ${r.job} ${r.sha}`);
  }
  git(dir, 'update-ref', 'refs/remotes/origin/ci-status', 'HEAD');
  return dir;
}
const find = (dir: string, sha: string, job: string, ref: string) =>
  spawnSync('bash', ['-c', `set -uo pipefail; H=${sha}; source "${LIB}"; c=$(rep ${job} ${ref}); echo "$c $(status "$c" ${job})"`], { cwd: dir, env, encoding: 'utf8' }).stdout.trim();

describe('ship.sh finds a commit\'s reports on ci-status', () => {
  it('a report far bigger than a pipe\'s buffer is found, with its status, under pipefail', () => {
    const dir = statusRepo([{ job: 'test', sha: 'abc1234', ref: 'dev', status: 'success', kb: 400 }]);
    const head = git(dir, 'rev-parse', '--short', 'HEAD');
    expect(find(dir, 'abc1234', 'test', 'dev')).toBe(`${head} success`);
  });
  it('the report of the asked branch, not the other branch\'s report of the same commit; nothing for a commit without one', () => {
    const dir = statusRepo([
      { job: 'test', sha: 'abc1234', ref: 'dev', status: 'success', kb: 200 },
      { job: 'test', sha: 'abc1234', ref: 'main', status: 'failure', kb: 200 },
    ]);
    const [main, dev] = git(dir, 'log', '--format=%h').split('\n');
    expect(find(dir, 'abc1234', 'test', 'dev')).toBe(`${dev} success`);
    expect(find(dir, 'abc1234', 'test', 'main')).toBe(`${main} failure`);
    expect(find(dir, 'def5678', 'test', 'dev')).toBe('');
  });
});
