/**
 * (owner, F21b, 13 Dec 2026) The monthly sources check: fetches every page the app quotes (src/app/sources.ts) and looks that
 * every quote is still on it. Run by .github/workflows/sources.yml once a month and by hand; never in the push pipeline, never
 * a gate for a release. It changes nothing in the app: a person updates a quote and CHECKED with the owner's yes.
 *
 * usage: npx tsx scripts/sources-check.ts [--state <file>]
 *   --state  the last run's blocked pages (read) and this run's (written): a page blocked twice in a row fails the run.
 *            A run by hand counts as a run: right after a first block it fails at once (that page is still blocked).
 * Exit 1 when a quote is missing, a link is broken, or a page was blocked two runs in a row; warnings (a small change of
 * wording, a new page date, a page blocked once) leave it at 0. The output is short: the report keeps its last 80 lines.
 */
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { allQuotes, type Source } from '../src/app/sources';
import { type PageState, dateOnPage, failures, matchQuote, normalize, pageState, pageText, words } from './sources-lib';

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const stateFile = arg('--state');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The whole run ends well inside the workflow's 20 minutes, so the state is always written: a page not reached by then is
 * "unreachable" (a warning, and a failure when it was also blocked last time). */
const DEADLINE = Date.now() + 10 * 60_000;

async function fetchPage(url: string): Promise<{ status: number; html: string; error?: string }> {
  let last: { status: number; html: string; error?: string } = { status: 0, html: '' };
  for (const wait of [0, 5000, 20000]) {
    if (wait && Date.now() + wait + 30000 > DEADLINE) break;
    if (wait) await sleep(wait);
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(Math.max(1000, Math.min(30000, DEADLINE - Date.now()))),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; sources-check)', 'accept-language': 'he,en;q=0.8' },
      });
      last = { status: res.status, html: await res.text() };
      if (res.status < 500 && res.status !== 429) return last;
    } catch (e) {
      last = { status: 0, html: '', error: String((e as Error).message ?? e).slice(0, 80) };
    }
  }
  return last;
}

/** A page by name, not by its address (a long address is masked as a token in the public report). */
const label = (s: Source) => `${new URL(s.url).host} · ${s.what}`;

async function main() {
  const quotes = allQuotes();
  const pages = new Map<string, Source>();
  for (const q of quotes) if (!pages.has(q.source.url)) pages.set(q.source.url, q.source);

  const before: string[] = stateFile && existsSync(stateFile) ? ((JSON.parse(readFileSync(stateFile, 'utf8')) as { blocked?: string[] }).blocked ?? []) : [];
  const states = new Map<string, PageState>();
  const counts = { ok: 0, changed: 0, missing: 0, unchecked: 0, broken: 0, blocked: 0, dates: 0 };
  const lines: string[] = [];

  for (const [url, src] of pages) {
    const { status, html, error } = Date.now() < DEADLINE ? await fetchPage(url) : { status: 0, html: '', error: 'the run ran out of time' };
    const text = pageText(html);
    const state = pageState(status, text);
    states.set(url, state);
    const mine = quotes.filter((q) => q.source.url === url);
    if (state !== 'ok') {
      if (state === 'broken') counts.broken++;
      else counts.blocked++;
      counts.unchecked += mine.length;
      lines.push(`PAGE ${state.toUpperCase()} (${status || error}) ${label(src)}${before.includes(url) && state !== 'broken' ? ' - the second run in a row' : ''}`);
      continue;
    }
    const norm = normalize(text);
    const pw = words(text);
    const pageDate = mine.map((q) => q.source.date).find((d) => !dateOnPage(d, text));
    if (pageDate) {
      counts.dates++;
      lines.push(`INFO page date ${pageDate} not found: the page may have been edited - ${label(src)}`);
    }
    for (const q of mine) {
      const results = (q.find ?? [q.text]).map((s) => ({ s, m: matchQuote(s, text, norm, pw) }));
      const worst = results.find((r) => r.m.state === 'missing') ?? results.find((r) => r.m.state === 'changed');
      if (!worst) {
        counts.ok++;
        continue;
      }
      counts[worst.m.state === 'missing' ? 'missing' : 'changed']++;
      const m = worst.m as Exclude<typeof worst.m, { state: 'ok' }>;
      lines.push(`${m.state === 'missing' ? 'MISSING' : 'CHANGED'} (${Math.round(m.similar * 100)}%) ${label(src)} [${q.ages}]`);
      lines.push(`  app:  ${worst.s}`);
      lines.push(`  page: ${m.page.slice(0, 300)}`);
    }
  }

  const blockedNow = [...states].filter(([, s]) => s === 'blocked' || s === 'unreachable').map(([u]) => u);
  if (stateFile) writeFileSync(stateFile, JSON.stringify({ at: new Date().toISOString(), blocked: blockedNow }, null, 2) + '\n');
  const fail = failures({ missing: counts.missing, broken: counts.broken, blockedNow, blockedBefore: before });
  const summary =
    `SOURCES ${fail.length ? 'FAILED' : 'OK'}: ${pages.size} pages, ${quotes.length} quotes - ok ${counts.ok}, changed ${counts.changed}, ` +
    `missing ${counts.missing}, not checked ${counts.unchecked}; pages broken ${counts.broken}, blocked ${counts.blocked}; page dates moved ${counts.dates}` +
    (fail.length ? ` - ${fail.join('; ')}` : '');
  for (const l of lines) console.log(l);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['```', ...lines, summary, '```', ''].join('\n'));
  process.exit(fail.length ? 1 : 0);
}

main().catch((e) => {
  console.error('sources check crashed:', e);
  process.exit(2);
});
