/**
 * Privacy guard: finds forbidden words (names, e-mail addresses, ...) in text.
 * Matching never reveals the word itself: callers only learn WHERE it was found.
 */
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HEBREW = /[֐-׿]/;
const BOUNDARY_BEFORE = '(?<![\\p{L}\\p{N}])';
const BOUNDARY_AFTER = '(?![\\p{L}\\p{N}])';
/** Hebrew one-letter prefixes: and, in, the, like, to, from, that. */
const HEBREW_PREFIX = '[בהוכלמש]{0,2}';

export function parseDenylist(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(/\r?\n/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && !w.startsWith('#'));
}

export function compileDenylist(words: string[]): RegExp[] {
  return words.map((w) => {
    if (w.includes('@')) return new RegExp(esc(w), 'iu'); // e-mail style: plain substring
    const prefix = HEBREW.test(w) && w.length >= 2 ? HEBREW_PREFIX : '';
    return new RegExp(`${BOUNDARY_BEFORE}${prefix}${esc(w)}${BOUNDARY_AFTER}`, 'iu');
  });
}

/** 1-based line numbers of lines containing any forbidden word, minus the 1-based lines in `skip`. */
export function findLines(text: string, patterns: RegExp[], skip: ReadonlySet<number> = new Set()): number[] {
  const hits: number[] = [];
  text.split('\n').forEach((line, i) => {
    if (!skip.has(i + 1) && patterns.some((p) => p.test(line))) hits.push(i + 1);
  });
  return hits;
}

/**
 * (owner, 13 Dec 2026) The owner asked for their own name as the copyright holder in LICENSE. Exempt: the FIRST line of the
 * repository's root LICENSE that is exactly a copyright line, nothing else (a second such line, any other line of LICENSE,
 * any other file, the build and the history are still checked). PRIVACY_NO_EXEMPT=1 turns it off for tests.
 */
const COPYRIGHT_LINE = /^Copyright \(c\) \d{4}(-\d{4})? [^.\n]+\. All rights reserved\.$/;
export function exemptLines(path: string, text: string): Set<number> {
  if (path === OWNER_NAME_FILE) {
    const i = text.split('\n').findIndex((l) => OWNER_NAME_LINE.test(l));
    return i < 0 ? new Set() : new Set([i + 1]);
  }
  if (path !== 'LICENSE') return new Set();
  const i = text.split('\n').findIndex((l) => COPYRIGHT_LINE.test(l));
  return i < 0 ? new Set() : new Set([i + 1]);
}

/**
 * (owner, 17 Dec 2026) "פרטיות ותנאים" names the owner as the one responsible (the law asks for the controller's name). Exempt:
 * the FIRST line of `src/app/privacyDoc.ts` that declares exactly `export const CONTROLLER = '<name>'; // privacy-guard:
 * owner-name`, and in the built site only that exact value (the bundle inlines it). Every other line of that file, every
 * other file, any other word in the build and the history are still checked. PRIVACY_NO_EXEMPT=1 turns it off for tests.
 */
export const OWNER_NAME_FILE = 'src/app/privacyDoc.ts';
// (review) a person's name only: letters (Hebrew or Latin) in up to four words, never an address, a key or a number
const OWNER_NAME_LINE = /^export const CONTROLLER = '(\p{L}{2,20}(?: \p{L}{1,20}){0,3})'; \/\/ privacy-guard: owner-name\b/u;
/** The name declared on the exempt line, or null. */
export function ownerName(text: string): string | null {
  for (const l of text.split('\n')) {
    const m = OWNER_NAME_LINE.exec(l);
    if (m) return m[1]!;
  }
  return null;
}
/** A built file with the declared name taken out, so only that exact value is exempt there. */
// (review) replaced by a mark that is no letter, never deleted: its neighbours are not joined into a new word
export const withoutOwnerName = (text: string, name: string | null): string => (name ? text.split(name).join('\u0000') : text);

export const matches = (text: string, patterns: RegExp[]): boolean => patterns.some((p) => p.test(text));

/**
 * (owner, 30 Nov 2026: these two only) Commits already pushed whose message holds a forbidden word that adds nothing new to what is public,
 * so they are skipped by the history scan instead of rewriting pushed history (never done). Full sha only, each with why.
 * Nothing else is skipped: the tree, the build and every other commit are still checked.
 */
export const EXEMPT_COMMITS: Readonly<Record<string, string>> = {
  'b366d5ac71d7f6334dc9fa307bef12482b5fce5f':
    'a merge made by `git pull`, whose default message names the remote address; the only word in it is the account name, ' +
    'already public in the repository and site addresses',
  // (owner, 30 Nov 2026) the same kind, pushed by the same session before it was told
  '57a16300073d8a14a16ddaeb30d51e3923bff3cd': 'the same kind of `git pull` merge message (the account name only)',
};

export const isExemptCommit = (sha: string): boolean => /^[0-9a-f]{40}$/.test(sha) && Object.hasOwn(EXEMPT_COMMITS, sha);
