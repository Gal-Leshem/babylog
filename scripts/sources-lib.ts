/**
 * (owner, F21b, 13 Dec 2026) The pure part of the monthly sources check: a page's HTML as text, the matching of a quote
 * against it, and the page's date. No network here (`scripts/sources-check.ts` fetches); unit-tested in tests/sources.test.ts.
 */

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…', shy: '' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Tags that sit inside a sentence (WHO bolds words in the middle of one): removed without a space, so a word stays whole. */
const INLINE = 'a|abbr|b|bdi|bdo|em|font|i|mark|q|s|small|span|strong|sub|sup|u';

/** A page's visible text: scripts and styles out, inline tags removed, every other tag a space, entities decoded. */
export function pageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(new RegExp(`</?(?:${INLINE})\\b[^>]*>`, 'gi'), '')
      .replace(/<[^>]+>/g, ' '),
  );
}

/**
 * What does not count as a change: niqqud and cantillation, the forms of quotes, geresh, gershayim and dashes (maqaf
 * included), spaces around a dash, direction and zero-width marks, runs of spaces, letter case.
 */
export function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .replace(/[־‐-―−]/g, '-')
    .replace(/[֑-ׇ]/g, '')
    .replace(/[​-‏‪-‮⁦-⁩­﻿]/g, '')
    .replace(/[״“”„‟«»]/g, '"')
    .replace(/[׳‘’‚‛`´]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/ ?- ?/g, '-')
    .toLowerCase()
    .trim();
}

/** The words of a text, punctuation left out (for the near match). */
export const words = (s: string): string[] =>
  normalize(s)
    .replace(/[^\p{L}\p{N}'"-]+/gu, ' ')
    .replace(/(^|\s)['"-]+|['"-]+(?=\s|$)/g, ' ')
    .split(' ')
    .filter(Boolean);

function editDistance(a: string[], b: string[]): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}

/** A quote whose closest words on the page differ by at most this share of its words is "changed" (a warning), not missing. */
export const NEAR = 0.3;

export type Match = { state: 'ok' } | { state: 'changed'; similar: number; page: string } | { state: 'missing'; similar: number; page: string };

/**
 * Is a sentence on the page? `ok`: all of it, after normalising; `changed`: a run of the page's words close to it (a small
 * change of wording; `page` is that run, for the report); `missing`: nothing close.
 */
export function matchQuote(sentence: string, text: string, normText = normalize(text), pageWords = words(text)): Match {
  const needle = normalize(sentence).replace(/[.:;,]+$/, '');
  if (needle && normText.includes(needle)) return { state: 'ok' };
  const q = words(sentence);
  let best = { d: Infinity, at: 0, len: 0 };
  for (let len = Math.max(1, q.length - 3); len <= q.length + 3; len++) {
    for (let i = 0; i + len <= pageWords.length; i++) {
      const w = pageWords.slice(i, i + len);
      if (!w.some((x) => q.includes(x))) continue;
      const d = editDistance(q, w);
      if (d < best.d) best = { d, at: i, len };
    }
  }
  const similar = q.length ? Math.max(0, 1 - best.d / q.length) : 0;
  // the closest words with a few around them, so the report shows what the page says now
  const page = pageWords.slice(Math.max(0, best.at - 3), best.at + best.len + 3).join(' ');
  return similar >= 1 - NEAR ? { state: 'changed', similar, page } : { state: 'missing', similar, page };
}

const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The ways the source sites write a date ('D.M.YYYY', or 'M.YYYY' for a month): "16 יולי 2025", "9/8/2026", "24 April 2019", "November 2024". */
export function dateForms(date: string): string[] {
  const p = date.split('.').map(Number);
  if (p.length === 2) {
    const [m, y] = p as [number, number];
    return [`${EN_MONTHS[m - 1]} ${y}`, `${HE_MONTHS[m - 1]} ${y}`];
  }
  const [d, m, y] = p as [number, number, number];
  return [`${d} ${HE_MONTHS[m - 1]} ${y}`, `${m}/${d}/${y}`, `${d} ${EN_MONTHS[m - 1]} ${y}`, `${EN_MONTHS[m - 1]} ${d}, ${y}`, `${d}.${m}.${y}`];
}

/** Does the page still carry the date the app shows for it? (Not: the page was probably edited. Information only.) */
export const dateOnPage = (date: string, text: string): boolean => {
  const t = normalize(text);
  // a whole date only: "5 ינואר 2025" is not inside "15 ינואר 2025"
  return dateForms(date).some((f) => new RegExp(`(^|[^0-9])${normalize(f).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}($|[^0-9])`).test(t));
};

export type PageState = 'ok' | 'blocked' | 'broken' | 'unreachable';

/** Signs of a page that is a bot wall rather than the page (status 200 included). */
const WALL = /captcha|access denied|request unsuccessful|just a moment|attention required|incapsula|are you a robot|enable javascript/i;

/**
 * What a fetch says about a page: `blocked` (a wall: 401, 403, 429, 503, or a short page that looks like one: not the page's
 * fault, checked again next month), `broken` (404, 410 or another error: the link has to change), `unreachable` (no answer).
 */
export function pageState(status: number, text: string): PageState {
  if (status === 0) return 'unreachable';
  if ([401, 403, 429, 503].includes(status)) return 'blocked';
  if (status >= 400) return 'broken';
  if (status >= 300) return 'broken';
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length < 1500 && WALL.test(t)) return 'blocked';
  if (t.length < 200) return 'blocked';
  return 'ok';
}

/** A run fails for a missing quote or a broken link, and for a page blocked or unreachable this run AND the last one. */
export function failures(r: { missing: number; broken: number; blockedNow: string[]; blockedBefore: string[] }): string[] {
  const out: string[] = [];
  if (r.missing) out.push(`${r.missing} quote(s) missing`);
  if (r.broken) out.push(`${r.broken} broken link(s)`);
  const again = r.blockedNow.filter((u) => r.blockedBefore.includes(u));
  if (again.length) out.push(`${again.length} page(s) blocked two runs in a row: check by hand`);
  return out;
}
