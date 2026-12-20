import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { EXEMPT_COMMITS, OWNER_NAME_FILE, compileDenylist, exemptLines, findLines, isExemptCommit, matches, ownerName, parseDenylist, withoutOwnerName } from '../scripts/privacy-lib';

const p = (...w: string[]) => compileDenylist(w);

describe('privacy word matching', () => {
  it('parses a list, ignoring blanks and comments', () => {
    expect(parseDenylist('A\n\n  B  \r\n# note\nC')).toEqual(['A', 'B', 'C']);
    expect(parseDenylist(undefined)).toEqual([]);
  });

  it('matches whole Latin words case-insensitively', () => {
    const d = p('Alex');
    expect(matches('Hello alex!', d)).toBe(true);
    expect(matches('user-alex-id', d)).toBe(true);
    expect(matches('Alexander', d)).toBe(false);
    expect(matches('galex', d)).toBe(false);
  });

  it('does not match inside longer words', () => {
    const d = p('Sam');
    expect(matches('sample', d)).toBe(false);
    expect(matches('Samurai', d)).toBe(false);
    expect(matches('by sam.', d)).toBe(true);
  });

  it('matches Hebrew names with and without one-letter prefixes', () => {
    const d = p('דנה');
    expect(matches('שלום דנה', d)).toBe(true);
    expect(matches('לדנה', d)).toBe(true);
    expect(matches('ובדנה', d)).toBe(true);
    expect(matches('דנהאל', d)).toBe(false);
    expect(matches('מדנה', d)).toBe(true);
  });

  it('matches e-mail addresses anywhere, case-insensitively', () => {
    const d = p('Someone.Name@example.com');
    expect(matches('contact: someone.name@example.com;', d)).toBe(true);
    expect(matches('someone.name@example.org', d)).toBe(false);
  });

  it('escapes regex characters in entries', () => {
    expect(matches('a b', p('a.b'))).toBe(false);
    expect(matches('a.b', p('a.b'))).toBe(true);
  });

  it('reports line numbers only', () => {
    const text = 'ok\nsecret here\nfine\nSECRET again';
    expect(findLines(text, p('secret'))).toEqual([2, 4]);
  });

  it('finds nothing when the list is empty', () => {
    expect(matches('anything', p())).toBe(false);
  });
});

describe('privacy check script', () => {
  const run = (env: Record<string, string>) => {
    try {
      const out = execFileSync('npx', ['tsx', 'scripts/privacy-check.ts'], { env: { ...process.env, ...env }, encoding: 'utf8', stdio: 'pipe' });
      return { code: 0, out };
    } catch (e) {
      const err = e as { status: number; stderr: string; stdout: string };
      return { code: err.status, out: err.stderr + err.stdout };
    }
  };

  it('refuses to run without a word list', () => {
    expect(run({ PRIVACY_DENYLIST: '' }).code).toBe(1);
  });

  it('passes for words that are not in the repository', () => {
    // Assembled at runtime so the literal does not itself appear in the repository.
    const absent = ['zzqx', 'absent', 'word', '91'].join('-');
    expect(run({ PRIVACY_DENYLIST: absent }).code).toBe(0);
  });

  // (owner, 30 Nov 2026) one pushed merge commit names the account in its message (from `git pull`); it is skipped by its full
  // sha only. The word is read from that commit at run time, so it is never written here.
  it('skips only the exempt commit: with the exemption off, the same word fails on it', () => {
    let msg = '';
    try {
      msg = execFileSync('git', ['log', '-1', '--format=%B', 'b366d5ac71d7f6334dc9fa307bef12482b5fce5f'], { encoding: 'utf8', stdio: 'pipe' });
    } catch {
      return; // a shallow clone without that commit: nothing to check
    }
    const word = /github\.com\/([^/\s]+)\//.exec(msg)?.[1];
    expect(word).toBeTruthy();
    expect(run({ PRIVACY_DENYLIST: word! }).code).toBe(0);
    const off = run({ PRIVACY_DENYLIST: word!, PRIVACY_NO_EXEMPT: '1' });
    expect(off.code).toBe(1);
    expect(off.out).toContain('git history: commit b366d5ac');
    expect(off.out.includes(word!)).toBe(false);
  });

  it('the exemption is by full sha only, and every entry says why', () => {
    for (const [sha, why] of Object.entries(EXEMPT_COMMITS)) {
      expect(sha).toMatch(/^[0-9a-f]{40}$/);
      expect(why.length).toBeGreaterThan(20);
    }
    expect(isExemptCommit('b366d5ac')).toBe(false);
  });

  // (owner, 13 Dec 2026) the copyright line of LICENSE may hold the owner's name; the words are read from that line at run
  // time, so they are never written here.
  it('exempts only the copyright line of LICENSE: with the exemption off, its words fail there', () => {
    const lines = readFileSync('LICENSE', 'utf8').split('\n');
    const n = lines.findIndex((l) => l.startsWith('Copyright (c)')) + 1;
    const holder = /^Copyright \(c\) \d{4} (.+)\. All rights reserved\.$/.exec(lines[n - 1] ?? '')?.[1] ?? '';
    const words = holder.split(' ').filter((w) => w.length > 2);
    expect(words.length).toBeGreaterThan(0);
    expect(run({ PRIVACY_DENYLIST: words.join('\n') }).code).toBe(0);
    const off = run({ PRIVACY_DENYLIST: words.join('\n'), PRIVACY_NO_EXEMPT: '1' });
    expect(off.code).toBe(1);
    expect(off.out).toContain(`LICENSE:${n}`);
    expect(words.some((w) => off.out.includes(w))).toBe(false);
  });

  it('the LICENSE exemption is one copyright line of the root LICENSE, nothing else', () => {
    const text = ['Title', 'Copyright (c) 2026 Someone. All rights reserved.', 'Someone again', 'Copyright (c) 2026 Other. All rights reserved.'].join('\n');
    expect([...exemptLines('LICENSE', text)]).toEqual([2]);
    expect(exemptLines('docs/LICENSE', text).size).toBe(0);
    expect(exemptLines('README.md', text).size).toBe(0);
    expect(exemptLines('LICENSE', 'Copyright (c) 2026 Someone, and more').size).toBe(0);
    expect(findLines(text, compileDenylist(['Someone', 'Other']), exemptLines('LICENSE', text))).toEqual([3, 4]);
  });

  it('fails without revealing the word', () => {
    // "revealing" certainly appears in this repository (this very test file), in few places: the list shows the first 50 only
    // ("privacy" itself grew past that once the app got a privacy page).
    const r = run({ PRIVACY_DENYLIST: 'revealing' });
    expect(r.code).toBe(1);
    expect(r.out).toContain('FAILED');
    expect(r.out).toMatch(/tests\/privacy\.test\.ts:\d+/);
    expect(r.out.toLowerCase().includes('revealing')).toBe(false);
  });
});

// (owner, 17 Dec 2026) the privacy page names the owner as responsible: one declared line, and that exact value in the build
describe('the controller name on the privacy page', () => {
  const line = "export const CONTROLLER = 'Zorblax Quint'; // privacy-guard: owner-name (owner)";
  const text = ['// Zorblax wrote this', line, "const x = 'Zorblax Quint';", line].join('\n');
  const p = compileDenylist(['Zorblax', 'Quint']);
  it('only the first declared line of that one file is skipped', () => {
    expect([...exemptLines(OWNER_NAME_FILE, text)]).toEqual([2]);
    expect(findLines(text, p, exemptLines(OWNER_NAME_FILE, text))).toEqual([1, 3, 4]);
    expect(exemptLines('src/app/other.ts', text).size).toBe(0);
    expect(exemptLines(OWNER_NAME_FILE, "export const CONTROLLER = 'Zorblax Quint';").size).toBe(0); // no marker, no skip
  });
  it('in the build only the exact declared value is taken out', () => {
    expect(ownerName(text)).toBe('Zorblax Quint');
    const built = 'a="Zorblax Quint";b="לZorblax Quint";c="Zorblax";d="Quint Zorblax"';
    expect(findLines(withoutOwnerName(built, ownerName(text)), p)).toEqual([1]); // c and d are still found
    expect(findLines(withoutOwnerName('a="Zorblax Quint"', ownerName(text)), p)).toEqual([]);
    expect(withoutOwnerName(built, null)).toBe(built);
    // (review) taking the name out never joins its neighbours into a word on the list
    expect(findLines(withoutOwnerName('Zorb"Zorblax Quint"lax', ownerName(text)), compileDenylist(['Zorblax']))).toEqual([]);
  });
  it('the declared value must look like a name: an address, a key or digits are not exempt', () => {
    for (const v of ['someone@example.com', 'AKfycbx-123', 'ab12', 'x', "a'b"])
      expect(ownerName(`export const CONTROLLER = '${v}'; // privacy-guard: owner-name`), v).toBeNull();
    expect(ownerName("export const CONTROLLER = 'זורבלקס קווינט'; // privacy-guard: owner-name")).toBe('זורבלקס קווינט');
  });
});

