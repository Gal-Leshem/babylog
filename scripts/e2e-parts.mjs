// The browser suite runs in parts at the same time (pipeline job "e2e": each speed, normal and against the slow mock server,
// split into shards). This checks the parts add up to the whole: for each speed, the shards together ran EVERY test of the full
// list exactly once, and every one passed. Without it a shard that found no tests (`--pass-with-no-tests`), a lost part or a
// changed split could pass with tests silently not run. Plain JS: no install needed.
//   node scripts/e2e-parts.mjs <dir> [<checks result> <e2e result>]
// <dir> holds, per part `<leg>` (e2e-1, e2e-slow-2, ...), `<leg>.list.json` (`playwright test --list --reporter=json`, the whole
// suite) and `<leg>.results.json` (the json reporter of that shard's run). The two results are the jobs' outcomes ("success").
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Every test in a Playwright json report: its id (file, line, titles and project) and its outcome. */
export function testsOf(report) {
  const out = [];
  const walk = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        out.push({ id: `${spec.file}:${spec.line}:${spec.column} ${[...titles, spec.title].join(' › ')} [${t.projectName ?? ''}]`, status: t.status });
      }
    }
    for (const s of suite.suites ?? []) walk(s, [...titles, s.title]); // describe blocks
  };
  for (const s of report.suites ?? []) walk(s, []); // one per file (the file is in each spec's id already)
  return out;
}

/** Checks the parts in `dir`. Returns the problems (empty: all good) and one summary line per speed. */
export function checkParts(dir) {
  const problems = [];
  const lines = [];
  const files = existsSync(dir) ? readdirSync(dir) : [];
  const legs = files.filter((f) => f.endsWith('.list.json')).map((f) => f.slice(0, -'.list.json'.length)).sort();
  const speeds = new Map(); // "e2e" | "e2e-slow" -> legs
  for (const leg of legs) {
    const speed = leg.replace(/-\d+$/, '');
    speeds.set(speed, [...(speeds.get(speed) ?? []), leg]);
  }
  for (const want of ['e2e', 'e2e-slow']) if (!speeds.has(want)) problems.push(`${want}: no part reported`);
  let whole = null;
  for (const [speed, parts] of speeds) {
    const ran = new Map();
    for (const leg of parts) {
      const list = testsOf(JSON.parse(readFileSync(join(dir, `${leg}.list.json`), 'utf8'))).map((t) => t.id).sort();
      if (list.length === 0) problems.push(`${leg}: the full list is empty`);
      if (whole === null) whole = list;
      else if (list.join('\n') !== whole.join('\n')) problems.push(`${leg}: its full list differs from the other parts' (${list.length} against ${whole.length})`);
      const res = join(dir, `${leg}.results.json`);
      if (!existsSync(res)) {
        problems.push(`${leg}: no results (the part did not run its tests)`);
        continue;
      }
      const tests = testsOf(JSON.parse(readFileSync(res, 'utf8')));
      if (tests.length === 0) problems.push(`${leg}: ran no tests`);
      for (const t of tests) {
        if (ran.has(t.id)) problems.push(`${speed}: ran twice: ${t.id}`);
        ran.set(t.id, t.status);
        if (t.status !== 'expected' && t.status !== 'skipped') problems.push(`${leg}: ${t.status}: ${t.id}`);
      }
    }
    const missing = (whole ?? []).filter((id) => !ran.has(id));
    for (const id of missing.slice(0, 20)) problems.push(`${speed}: did not run: ${id}`);
    if (missing.length > 20) problems.push(`${speed}: ...and ${missing.length - 20} more did not run`);
    for (const id of ran.keys()) if (whole && !whole.includes(id)) problems.push(`${speed}: ran a test outside the full list: ${id}`);
    const skipped = [...ran.values()].filter((s) => s === 'skipped').length;
    lines.push(`${speed}: ${ran.size} of ${(whole ?? []).length} tests ran in ${parts.length} parts${skipped ? ` (${skipped} skipped)` : ''}`);
  }
  return { problems, lines };
}

// run as a script (a module import, as in the unit tests, runs nothing); compared as paths, so no spelling of the path can skip the check
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir = '.ci-logs', ...jobs] = process.argv.slice(2);
  const { problems, lines } = checkParts(dir);
  for (const l of lines) console.log(l);
  const names = ['checks', 'e2e'];
  jobs.forEach((r, i) => {
    if (r !== 'success') problems.push(`job ${names[i] ?? i}: ${r}`);
  });
  for (const p of problems) console.log(`PROBLEM ${p}`);
  console.log(problems.length ? `PARTS FAILED (${problems.length})` : 'every browser test ran and passed, at both speeds');
  process.exit(problems.length ? 1 : 0);
}
