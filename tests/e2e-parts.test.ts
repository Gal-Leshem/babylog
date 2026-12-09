import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkParts, testsOf } from '../scripts/e2e-parts.mjs';

// (9 Dec) The browser suite runs in parts at the same time; scripts/e2e-parts.mjs proves the parts add up to the whole suite.
type Spec = { file: string; line: number; title: string; status?: string };
const report = (specs: Spec[], describe?: string) => {
  const byFile = new Map<string, Spec[]>();
  for (const s of specs) byFile.set(s.file, [...(byFile.get(s.file) ?? []), s]);
  return {
    suites: [...byFile].map(([file, ss]) => {
      const specsJson = ss.map((s) => ({ title: s.title, file, line: s.line, column: 1, tests: [{ projectName: '', status: s.status ?? 'skipped' }] }));
      return describe
        ? { title: file, file, specs: [], suites: [{ title: describe, file, specs: specsJson, suites: [] }] }
        : { title: file, file, specs: specsJson, suites: [] };
    }),
  };
};
const ALL: Spec[] = [
  { file: 'a.spec.ts', line: 1, title: 'one' },
  { file: 'a.spec.ts', line: 9, title: 'two' },
  { file: 'b.spec.ts', line: 3, title: 'three' },
];
const passed = (specs: Spec[]) => specs.map((s) => ({ ...s, status: 'expected' }));

function dir(parts: Parts): string {
  const d = mkdtempSync(join(tmpdir(), 'parts-'));
  for (const [leg, p] of Object.entries(parts)) {
    writeFileSync(join(d, `${leg}.list.json`), JSON.stringify(report(p.list ?? ALL)));
    if (p.results) writeFileSync(join(d, `${leg}.results.json`), JSON.stringify(report(p.results)));
  }
  return d;
}
type Parts = Record<string, { results?: Spec[]; list?: Spec[] }>;
const whole = (normal = [ALL.slice(0, 2), ALL.slice(2)], slow = [ALL.slice(0, 1), ALL.slice(1)]): Parts =>
  Object.fromEntries([
    ...normal.map((r, i) => [`e2e-${i + 1}`, { results: passed(r) }]),
    ...slow.map((r, i) => [`e2e-slow-${i + 1}`, { results: passed(r) }]),
  ]);

describe('the browser test parts add up to the whole suite', () => {
  it('every test ran once and passed at both speeds: no problem', () => {
    const { problems, lines } = checkParts(dir(whole()));
    expect(problems).toEqual([]);
    expect(lines).toEqual(['e2e: 3 of 3 tests ran in 2 parts', 'e2e-slow: 3 of 3 tests ran in 2 parts']);
  });
  it('a test no part ran is named', () => {
    const { problems } = checkParts(dir(whole([ALL.slice(0, 2), []])));
    expect(problems).toContain('e2e-2: ran no tests');
    expect(problems.join('\n')).toMatch(/e2e: did not run: b\.spec\.ts:3:1 three/);
  });
  it('a failed or flaky test fails the check, even if the part said success', () => {
    const parts = whole();
    parts['e2e-slow-2']!.results = [{ ...ALL[1]!, status: 'unexpected' }, { ...ALL[2]!, status: 'flaky' }];
    expect(checkParts(dir(parts)).problems).toEqual([
      'e2e-slow-2: unexpected: a.spec.ts:9:1 two []',
      'e2e-slow-2: flaky: b.spec.ts:3:1 three []',
    ]);
  });
  it('a part without results, a missing speed and a test run twice are problems', () => {
    const parts = whole();
    delete parts['e2e-1']!.results;
    expect(checkParts(dir(parts)).problems).toContain('e2e-1: no results (the part did not run its tests)');
    const noSlow: Parts = Object.fromEntries(Object.entries(whole()).filter(([k]) => k.startsWith('e2e-') && !k.startsWith('e2e-slow')));
    expect(checkParts(dir(noSlow)).problems).toContain('e2e-slow: no part reported');
    expect(checkParts(dir(whole([ALL, ALL.slice(2)]))).problems).toContain('e2e: ran twice: b.spec.ts:3:1 three []');
  });
  it('parts that disagree on the full list are a problem', () => {
    const parts = whole();
    parts['e2e-2']!.list = ALL.slice(0, 2);
    expect(checkParts(dir(parts)).problems).toContain("e2e-2: its full list differs from the other parts' (2 against 3)");
  });
  it('run as the pipeline runs it, it fails on a problem or a failed job and passes only when all is well', () => {
    const run = (d: string, ...jobs: string[]) => spawnSync('node', ['scripts/e2e-parts.mjs', d, ...jobs], { encoding: 'utf8' });
    const good = run(dir(whole()), 'success', 'success');
    expect(good.status).toBe(0);
    expect(good.stdout).toContain('every browser test ran and passed, at both speeds');
    const failedJob = run(dir(whole()), 'success', 'failure');
    expect(failedJob.status).toBe(1);
    expect(failedJob.stdout).toContain('PROBLEM job e2e: failure');
    const empty = run(mkdtempSync(join(tmpdir(), 'parts-')), 'success', 'success');
    expect(empty.status).toBe(1);
    expect(empty.stdout).toContain('PROBLEM e2e: no part reported');
  });
  it('a test inside a describe block is told apart by the block (the same line, run at several phone heights)', () => {
    expect(testsOf(report([ALL[0]!], 'phone height 560')).map((t: { id: string }) => t.id)).toEqual(['a.spec.ts:1:1 phone height 560 › one []']);
  });
});

describe('the pipeline runs the browser suite in parts and still tests everything', () => {
  const yml = readFileSync('.github/workflows/pipeline.yml', 'utf8');
  const job = (name: string): string => {
    const m = yml.match(new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [a-z#]|$)`));
    if (!m) throw new Error(`no job ${name}`);
    return m[1]!;
  };
  it('both speeds, the slow one against the 250 ms mock, every shard of the matrix in the shard option', () => {
    const e = job('e2e');
    expect(e).toMatch(/speed: \[normal, slow\]/);
    expect(e).toMatch(/MOCK_DELAY: \$\{\{ matrix\.speed == 'slow' && '250' \|\| '0' \}\}/);
    const shards = e.match(/shard: \[([\d, ]+)\]/)![1]!.split(',').map((s) => Number(s.trim()));
    expect(shards).toEqual(Array.from({ length: shards.length }, (_, i) => i + 1));
    expect(e).toContain(`--shard=\${{ matrix.shard }}/${shards.length}`);
    expect(e).toMatch(/fail-fast: false/);
    expect(e).toMatch(/--list --reporter=json > "\.ci-logs\/\$LEG\.list\.json"/);
    expect(e).toMatch(/E2E_RESULTS="\.ci-logs\/\$LEG\.results\.json"/);
  });
  it('the test report waits for the checks and every part, checks they add up, and gates the site and production', () => {
    const t = job('test');
    expect(t).toMatch(/needs: \[checks, e2e\]/);
    expect(t).toMatch(/if: always\(\)/);
    expect(t).toMatch(/node scripts\/e2e-parts\.mjs \.ci-logs "\$\{\{ needs\.checks\.result \}\}" "\$\{\{ needs\.e2e\.result \}\}"/);
    expect(t).toMatch(/report\.sh test/);
    expect(job('pages')).toMatch(/needs: test/);
    expect(job('prod')).toMatch(/needs: \[test, server\]/);
  });
  it('the checks keep everything the old test job ran before the browser tests', () => {
    const c = job('checks');
    for (const step of ['typecheck npm run typecheck', 'unit npm test', 'build-app npm run build', 'build-server npm run build:server', 'privacy npm run privacy']) {
      expect(c).toContain(`run-logged.sh ${step}`);
    }
    expect(c).toMatch(/fetch-depth: 0/); // the privacy check reads the whole history
  });
});
