import { readFileSync, writeFileSync } from 'node:fs';
import { appTexts, checkText, formatLedger, LEDGER_PATH, ledgerState, readLedger, type Status, type Text } from './copy-lib';

/**
 * The mechanical half of the copy skill (.claude/skills/copy/SKILL.md):
 *   npx tsx scripts/copy-check.ts                        texts nobody reviewed (new or changed), with their findings
 *   npx tsx scripts/copy-check.ts --all [status] [file]  every text with findings (a sweep), by status and/or file
 *   npx tsx scripts/copy-check.ts --mark reviewed|owner [file...]
 *                                                        after the review: ledger the unreviewed texts, drop the stale
 *   npx tsx scripts/copy-check.ts --mark reviewed|owner --texts <file>
 *                                                        a sweep: these texts (one a line, as the report prints them)
 * Exit 1 when a text that is not legacy or owner wording breaks a `fail` rule, or (default mode) a text is unreviewed.
 */
const args = process.argv.slice(2);
const texts = appTexts();
const ledger = readLedger();

const show = (t: Text, tag = '') => {
  const f = checkText(t);
  console.log(`${tag}${t.file}:${t.line}  ${t.text}`);
  for (const x of f) console.log(`    ${x.level === 'fail' ? 'FAIL' : 'warn'} ${x.rule}: ${x.why}`);
};

if (args[0] === '--mark') {
  const status = args[1] as Status;
  if (status !== 'reviewed' && status !== 'owner') {
    console.log('--mark takes reviewed or owner (legacy is only the state before 21 Dec 2026)');
    process.exit(2);
  }
  const listAt = args.indexOf('--texts');
  const files = args.slice(2).filter((_, i) => listAt < 0 || (i + 2 !== listAt && i + 2 !== listAt + 1));
  const { unreviewed, stale } = ledgerState(texts, ledger);
  let pick = unreviewed.filter((t) => files.length === 0 || files.includes(t.file));
  if (listAt >= 0) {
    // a sweep marks texts already in the ledger (legacy) by their exact words
    const wanted = new Set(readFileSync(args[listAt + 1] ?? '', 'utf8').split('\n').map((l) => l.trim()).filter(Boolean));
    pick = texts.filter((t) => wanted.has(t.text));
    const missing = [...wanted].filter((w) => !texts.some((t) => t.text === w));
    if (missing.length) {
      console.log(`Not in the app (check the words): ${missing.join(' | ')}`);
      process.exit(1);
    }
  }
  const failing = status === 'reviewed' ? pick.filter((t) => checkText(t).some((f) => f.level === 'fail')) : [];
  if (failing.length) {
    console.log('Not marked: these break a fail rule (fix them, or mark the owner\'s own wording with --mark owner):');
    for (const t of failing) show(t, '  ');
    process.exit(1);
  }
  for (const t of pick) ledger[t.text] = status;
  for (const k of stale) delete ledger[k];
  writeFileSync(LEDGER_PATH, formatLedger(ledger));
  console.log(`${LEDGER_PATH}: ${new Set(pick.map((t) => t.text)).size} marked ${status}, ${stale.length} stale removed`);
  process.exit(0);
}

if (args[0] === '--all') {
  const status = args.find((a) => ['legacy', 'reviewed', 'owner'].includes(a));
  const file = args.find((a) => a.includes('/'));
  const seen = new Set<string>();
  let n = 0;
  for (const t of texts) {
    if (status && ledger[t.text] !== status) continue;
    if (file && !t.file.startsWith(file)) continue;
    if (seen.has(t.text) || checkText(t).length === 0) continue;
    seen.add(t.text);
    n++;
    show(t, `[${ledger[t.text] ?? 'new'}] `);
  }
  console.log(`\n${n} text(s) with findings`);
  process.exit(0);
}

const { unreviewed, failing, stale } = ledgerState(texts, ledger);
for (const t of unreviewed) show(t, '[new] ');
const failsOld = failing.filter((f) => f.text in ledger);
for (const f of failsOld) console.log(`FAIL in a reviewed text ${f.file}:${f.line} ${f.rule}: ${f.text}`);
console.log(
  `\nCOPY: ${new Set(unreviewed.map((t) => t.text)).size} unreviewed text(s), ${failing.length} fail finding(s), ${stale.length} stale ledger entr(ies)` +
    (unreviewed.length ? '\n  -> review them with the copy skill, then: npx tsx scripts/copy-check.ts --mark reviewed' : ''),
);
process.exit(unreviewed.length || failing.length ? 1 : 0);
