import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from '@babel/parser';

/**
 * (owner, 21 Dec 2026) Hebrew proofreading and microcopy review: every text a parent sees or hears passes it before it goes
 * live. The skill is `.claude/skills/copy/SKILL.md`; this file is its mechanical half:
 *  - `extractTexts` finds every Hebrew text in the app's code (string literals, template literals, JSX text);
 *  - `checkText` applies the rules that need no judgement (`fail`: never in a reviewed text; `warn`: the reviewer decides);
 *  - the ledger (`docs/copy/ledger.json`) records each text's state, so `npm test` fails on a text nobody reviewed.
 */

export const LEDGER_PATH = 'docs/copy/ledger.json';
/** Where the parent's texts live. Tests, e2e and qa are not the app. */
export const SCAN_ROOTS = ['src', 'scripts/shortcuts'];

/**
 * - legacy: in the app before the skill (21 Dec 2026), not yet swept; its `fail` findings wait for the sweep.
 * - reviewed: passed the skill's review (both halves).
 * - owner: the owner's own wording; changed only with the owner's yes, even when a rule flags it.
 */
export type Status = 'legacy' | 'reviewed' | 'owner';
export type Ledger = Record<string, Status>;

export interface Text {
  file: string;
  line: number;
  text: string;
}

const HEBREW = /[\u05D0-\u05EA]/;

/**
 * Not reviewed, by the owner's scope (21 Dec 2026): the full legal text of "פרטיות ותנאים" (its accessible summary cards
 * ARE reviewed). And never a line the privacy guard exempts (the owner's name must not be copied into the ledger).
 */
const SKIP_DECLARATIONS: { file: string; name: string }[] = [{ file: 'src/app/privacyDoc.ts', name: 'DOC' }];

/** Whitespace as a parent sees it: runs of spaces and new lines in JSX or a long literal are one space. */
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

interface Node {
  type: string;
  loc?: { start: { line: number } };
  [k: string]: unknown;
}

export function extractTexts(file: string, source: string): Text[] {
  const ast = parse(source, {
    sourceType: 'module',
    plugins: file.endsWith('x') ? ['typescript', 'jsx'] : ['typescript'],
    errorRecovery: true,
  }) as unknown as Node;
  const lines = source.split('\n');
  const out: Text[] = [];
  const skip = SKIP_DECLARATIONS.filter((d) => d.file === file).map((d) => d.name);
  const add = (node: Node, raw: string) => {
    const text = tidy(raw);
    if (!HEBREW.test(text)) return;
    const line = node.loc?.start.line ?? 0;
    if ((lines[line - 1] ?? '').includes('privacy-guard')) return;
    out.push({ file, line, text });
  };
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== 'object' || typeof (node as Node).type !== 'string') return;
    const n = node as Node;
    const id = n.id as Node | undefined;
    if (n.type === 'VariableDeclarator' && id?.type === 'Identifier' && skip.includes(id.name as string)) return;
    if (n.type === 'StringLiteral' || n.type === 'JSXText') return add(n, n.value as string);
    if (n.type === 'TemplateLiteral') {
      // `a ${x} b` is read as one sentence: the substitutions become "{}"
      const quasis = n.quasis as { value: { cooked: string | null; raw: string } }[];
      add(n, quasis.map((q) => q.value.cooked ?? q.value.raw).join('{}'));
      return visit(n.expressions);
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || k === 'start' || k === 'end' || k === 'leadingComments' || k === 'trailingComments' || k === 'innerComments' || k === 'extra') continue;
      if (v && typeof v === 'object') visit(v);
    }
  };
  visit((ast as Node).program);
  return out;
}

export function sourceFiles(root = '.'): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(join(root, dir)).sort()) {
      const rel = `${dir}/${name}`;
      if (statSync(join(root, rel)).isDirectory()) walk(rel);
      else if (/\.tsx?$/.test(name) && !name.endsWith('.d.ts')) out.push(rel);
    }
  };
  for (const r of SCAN_ROOTS) walk(r);
  return out;
}

export function appTexts(root = '.'): Text[] {
  return sourceFiles(root).flatMap((f) => extractTexts(f, readFileSync(join(root, f), 'utf8')));
}

// ---------------------------------------------------------------- rules

export type Level = 'fail' | 'warn';
export interface Rule {
  id: string;
  level: Level;
  /** What the reviewer should do, in one line (the report to the owner is written in Hebrew by the session). */
  why: string;
  test: (text: string, file: string) => boolean;
  /** Applies to every text, legacy and owner wording too (the owner's punctuation decisions, 21 Dec 2026). */
  always?: boolean;
}

const W = '(?<![\\u05D0-\\u05EA])'; // a Hebrew word starts here
const E = '(?![\\u05D0-\\u05EA])'; // a Hebrew word ends here
const word = (alts: string[], prefix = '') => new RegExp(`${W}${prefix}(?:${alts.join('|')})${E}`);

/** Masculine singular address (the app writes without gender: verbal noun, infinitive, "אפשר ל", multigender words). */
const MASC = word(['הקש', 'לחץ', 'הזן', 'היכנס', 'הירשם', 'בחר', 'סמן', 'הוסף', 'מחק', 'גע', 'גלול', 'עבור', 'סנכרן', 'תוכל', 'תרצה', 'אתה', 'הנך', 'הינך', 'שים לב']);
/** Plural imperative: allowed in a short error ("נסו שוב"), otherwise the reviewer prefers a gender-free form. */
const PLURAL_IMP = word(['נסו', 'בחרו', 'לחצו', 'הקישו', 'הוסיפו', 'פתחו', 'שימו', 'כתבו', 'סמנו', 'הסירו', 'בדקו', 'היכנסו', 'מחקו', 'הזינו']);
/** "יש ל" + an infinitive (formal, like a form); not possession ("יש לך", "יש לנו"). */
const YESH_LE = new RegExp(`${W}יש ל(?!(?:ך|ו|ה|י|נו|כם|כן|הם|הן)${E})[\\u05D0-\\u05EA]{2,}`);

/** One term per thing (`.claude/skills/copy/GLOSSARY.md`): a banned variant fails, a doubtful one is a question. */
export const BANNED_TERMS: { bad: RegExp; use: string }[] = [
  { bad: /(?<!ו)וידג׳ט/, use: 'ווידג׳ט' },
  { bad: word(['שמרטף', 'שמרטפית', 'בייבי סיטר', 'בייבי-סיטר'], '[בהוכלמש]{0,2}'), use: 'בייביסיטר' },
  { bad: word(['סינכרון'], '[בהוכלמש]{0,2}'), use: 'סנכרון' },
  { bad: word(['יישומון'], '[בהוכלמש]{0,2}'), use: 'ווידג׳ט' },
  // (owner, 21 Dec) the app may run on any device: "מכשיר" everywhere ("האייפון" only where an iPhone setting is meant)
  { bad: word(['טלפון', 'טלפונים'], '[בהוכלמש]{0,2}'), use: 'מכשיר' },
];
export const DOUBTFUL_TERMS: { bad: RegExp; use: string }[] = [
  { bad: word(['משתמש', 'משתמשת', 'משתמשים'], '[בהוכלמש]{0,2}'), use: 'הורה / מטפל (who exactly?)' },
  { bad: word(['אירוע', 'אירועים'], '[בהוכלמש]{0,2}'), use: 'רישום' },
];

export const RULES: Rule[] = [
  {
    id: 'punctuation',
    level: 'fail',
    always: true,
    why: 'one character per mark (owner, 21 Dec): quotes and gershayim ״, geresh ׳, hyphen -, a pause " — ", ellipsis …',
    test: (t) =>
      /"[^"]*[\u05D0-\u05EA][^"]*"|[\u05D0-\u05EA]"|"[\u05D0-\u05EA]/.test(t) || // straight double quotes around or beside Hebrew
      /[\u05D0-\u05EA]'|'[\u05D0-\u05EA]/.test(t) || // a straight single quote beside Hebrew
      /[\u05BE\u2013\u2212\u2018\u2019\u201C\u201D\u201E]/.test(t) || // maqaf, en dash, minus, curly quotes
      /\.\.\./.test(t) || // three dots, not …
      /\s-\s|\S—|—\S/.test(t), // a pause is " — " with spaces, never " - "
  },
  { id: 'masculine', level: 'fail', why: 'addresses a man only: use a verbal noun, an infinitive, "אפשר ל..." or a multigender word', test: (t) => MASC.test(t) },
  { id: 'slash-gender', level: 'fail', why: 'slash or dot gender forms ("משתמש/ת") are heavy in a UI: rephrase without gender', test: (t) => /[\u05D0-\u05EA][/.](?:ת|ה|ית|ות|ים|יות)(?![\u05D0-\u05EA])/.test(t) },
  { id: 'please', level: 'fail', why: '"אנא" / "נא" is stiff: say what to do plainly', test: (t) => word(['אנא', 'נא']).test(t) },
  { id: 'generic-error', level: 'fail', why: 'an error says what happened and what to do now, not "an error occurred"', test: (t) => /שגיאה לא צפויה|אירעה שגיאה|משהו השתבש|שגיאה כללית|תקלה לא ידועה/.test(t) },
  { id: 'oops', level: 'fail', why: 'no interjections in errors ("אופס"): they sound insincere (Apple, NN/g)', test: (t) => word(['אופס', 'אויש', 'אוי']).test(t) },
  {
    id: 'latin-geresh',
    level: 'fail',
    why: 'Hebrew geresh ׳ and gershayim ״ in abbreviations and loanwords ("דק׳", "מ״ל", "ג׳"), not the Latin \' and "',
    // an abbreviation ends one letter after its gershayim; a geresh ends a short word or sits inside a loanword (ג'ט, צ'יפס)
    test: (t) => /[\u05D0-\u05EA]"[\u05D0-\u05EA](?![\u05D0-\u05EA])/.test(t) || /(?<![\u05D0-\u05EA])[\u05D0-\u05EA]{1,3}'(?![\u05D0-\u05EA])/.test(t) || /[גזצ]'[\u05D0-\u05EA]/.test(t),
  },
  { id: 'dash-range', level: 'fail', why: 'a range in words ("בין 2 ל-4"), never "2-4" (it flips in RTL)', test: (t) => /\d\s*[–—-]\s*\d/.test(t) && !/\d{4}-\d{2}-\d{2}/.test(t) },
  { id: 'baby-words', level: 'fail', why: 'words that agree with the baby come from src/app/words.ts', test: (t, f) => f.startsWith('src/app/screens/') && word(['נרדם', 'נרדמה', 'התעורר', 'התעוררה', 'ישן', 'ישנה']).test(t) && !/יש(?:נה|נם) /.test(t) },
  { id: 'term', level: 'fail', why: 'a term outside the glossary', test: (t) => BANNED_TERMS.some((b) => b.bad.test(t)) },
  { id: 'yesh-le', level: 'warn', why: '"יש ל..." is correct but formal: prefer "אפשר ל..." or "כדי ל..., ..." (owner wording stays)', test: (t) => YESH_LE.test(t) },
  { id: 'plural-imperative', level: 'warn', why: 'plural imperative: fine in a short error ("נסו שוב"), elsewhere prefer a gender-free form', test: (t) => PLURAL_IMP.test(t) },
  { id: 'we', level: 'warn', why: 'who is "we"? (Apple: avoid "we", say what happened)', test: (t) => word(['אנחנו', 'אנו', 'נשמח', 'ננסה'], '[וש]?').test(t) },
  { id: 'exclaim', level: 'warn', why: 'one "!" at most, and only for good news', test: (t) => /!.*!/.test(t) },
  { id: 'term-doubt', level: 'warn', why: 'check the term against the glossary', test: (t) => DOUBTFUL_TERMS.some((b) => b.bad.test(t)) },
];

export interface Finding extends Text {
  rule: string;
  level: Level;
  why: string;
}

export function checkText(t: Text): Finding[] {
  return RULES.filter((r) => r.test(t.text, t.file)).map((r) => ({ ...t, rule: r.id, level: r.level, why: r.why }));
}

// ---------------------------------------------------------------- ledger

export function readLedger(root = '.'): Ledger {
  return JSON.parse(readFileSync(join(root, LEDGER_PATH), 'utf8')) as Ledger;
}

/** Sorted, one text a line: a review shows in the diff as the texts it marked. */
export function formatLedger(l: Ledger): string {
  const keys = Object.keys(l).sort();
  return `{\n${keys.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(l[k])}`).join(',\n')}\n}\n`;
}

export interface LedgerState {
  /** In the app, not in the ledger: nobody reviewed it. */
  unreviewed: Text[];
  /** `fail` findings on texts that are new or marked reviewed (legacy and owner texts wait for the sweep / the owner). */
  failing: Finding[];
  /** In the ledger, no longer in the app. */
  stale: string[];
}

export function ledgerState(texts: Text[], ledger: Ledger): LedgerState {
  const inApp = new Set(texts.map((t) => t.text));
  const unreviewed = texts.filter((t) => !(t.text in ledger));
  const always = new Set(RULES.filter((r) => r.always).map((r) => r.id));
  const failing = texts
    .flatMap(checkText)
    .filter((f) => f.level === 'fail' && ((ledger[f.text] !== 'legacy' && ledger[f.text] !== 'owner') || always.has(f.rule)));
  const stale = Object.keys(ledger).filter((k) => !inApp.has(k));
  return { unreviewed, failing, stale };
}
