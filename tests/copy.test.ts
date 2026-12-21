import { describe, expect, it } from 'vitest';
import { appTexts, checkText, extractTexts, formatLedger, ledgerState, readLedger } from '../scripts/copy-lib';

const rules = (text: string, file = 'src/app/screens/Home.tsx') => checkText({ file, line: 1, text }).map((f) => f.rule);

describe('copy review (owner, 21 Dec 2026): no text goes live unreviewed', () => {
  it('every Hebrew text in the app is in the ledger (a new or changed text needs the copy skill, then --mark)', () => {
    const { unreviewed } = ledgerState(appTexts(), readLedger());
    expect(unreviewed.map((t) => `${t.file}:${t.line} ${t.text}`)).toEqual([]);
  });

  it('no reviewed or new text breaks a fail rule (legacy waits for the sweep, owner wording for the owner)', () => {
    const { failing } = ledgerState(appTexts(), readLedger());
    expect(failing.map((f) => `${f.file}:${f.line} ${f.rule}: ${f.text}`)).toEqual([]);
  });

  it('the ledger holds no text that left the app, and is stored sorted', () => {
    const ledger = readLedger();
    expect(ledgerState(appTexts(), ledger).stale).toEqual([]);
    expect(Object.keys(ledger)).toEqual(Object.keys(ledger).sort());
    expect(formatLedger(ledger)).toContain('": "');
  });

  it('a text that breaks a rule fails only once it is not legacy', () => {
    const t = [{ file: 'src/app/screens/X.tsx', line: 1, text: 'שגיאה לא צפויה' }];
    expect(ledgerState(t, { 'שגיאה לא צפויה': 'legacy' }).failing).toEqual([]);
    expect(ledgerState(t, { 'שגיאה לא צפויה': 'reviewed' }).failing.map((f) => f.rule)).toEqual(['generic-error']);
    expect(ledgerState(t, {}).unreviewed).toHaveLength(1);
  });
});

describe('copy-lib: finding the texts', () => {
  it('reads string, template and JSX texts, one sentence each, and skips comments and Latin', () => {
    const src = [
      "// הערה שלא מוצגת",
      "const a = 'שמירה';",
      'const b = `נשארו ${n} דק׳`;',
      "const c = 'Save';",
      'const d = <p className="x">',
      '  רישום   חדש',
      '</p>;',
    ].join('\n');
    expect(extractTexts('src/app/screens/X.tsx', src).map((t) => [t.line, t.text])).toEqual([
      [2, 'שמירה'],
      [3, 'נשארו {} דק׳'],
      [5, 'רישום חדש'],
    ]);
  });

  it('skips the full legal text of the privacy page and every line the privacy guard exempts', () => {
    const src = "export const CONTROLLER = 'שם'; // privacy-guard: owner-name\nexport const CARDS = ['כרטיס'];\nexport const DOC = ['סעיף'];";
    expect(extractTexts('src/app/privacyDoc.ts', src).map((t) => t.text)).toEqual(['כרטיס']);
  });
});

describe('copy-lib: rules', () => {
  it('fails masculine address, slash forms and "אנא"; passes gender-free forms', () => {
    expect(rules('הקש על הכפתור')).toContain('masculine');
    expect(rules('סנכרן עכשיו')).toContain('masculine');
    expect(rules('קראתי ואני מסכים/ה')).toContain('slash-gender');
    expect(rules('אנא נסו שוב')).toContain('please');
    expect(rules('סנכרון עכשיו')).toEqual([]);
    expect(rules('אפשר להוסיף אחר כך')).toEqual([]);
    expect(rules('קראתי ואישרתי')).toEqual([]);
  });

  it('fails errors that do not say what to do, and interjections', () => {
    expect(rules('שגיאה לא צפויה')).toContain('generic-error');
    expect(rules('משהו השתבש')).toContain('generic-error');
    expect(rules('אופס, לא נשמר')).toContain('oops');
    expect(rules('לא נשמר: אין חיבור לאינטרנט')).toEqual([]);
  });

  it('wants the Hebrew geresh and gershayim, but leaves quotation marks alone', () => {
    expect(rules("45 דק'")).toContain('latin-geresh');
    expect(rules('120 מ"ל')).toContain('latin-geresh');
    expect(rules("ווידג'ט")).toContain('latin-geresh');
    expect(rules('45 דק׳, 120 מ״ל')).toEqual([]);
    expect(rules('אפשר להחזיר אותה ב"בחירת שאלות"')).not.toContain('latin-geresh');
    expect(rules("במסך 'אני והמשפחה'")).not.toContain('latin-geresh');
  });

  it('keeps one character per punctuation mark, in every text, legacy too (owner, 21 Dec)', () => {
    expect(rules('אפשר להחזיר אותה ב"בחירת שאלות"')).toContain('punctuation');
    expect(rules("במסך 'אני והמשפחה'")).toContain('punctuation');
    expect(rules('בו־זמנית')).toContain('punctuation');
    expect(rules('שאלה חדשה...')).toContain('punctuation');
    expect(rules('לחצו שוב לאישור - ינתק')).toContain('punctuation');
    expect(rules('בין 2–4')).toContain('punctuation');
    expect(rules('אפשר להחזיר אותה ב״בחירת שאלות״, בו-זמנית, שאלה חדשה… לחיצה נוספת לאישור — ינתק')).toEqual([]);
    expect(rules('Sheet "Events": one row per event / שורה לכל אירוע')).not.toContain('punctuation');
    const t = [{ file: 'src/app/screens/X.tsx', line: 1, text: 'שאלה חדשה...' }];
    expect(ledgerState(t, { 'שאלה חדשה...': 'legacy' }).failing.map((f) => f.rule)).toEqual(['punctuation']);
  });

  it('fails a range with a dash and a word about the baby written in a screen', () => {
    expect(rules('2-4 שעות')).toContain('dash-range');
    expect(rules('בין 2 ל-4 שעות')).toEqual([]);
    expect(rules('התינוק נרדם')).toContain('baby-words');
    expect(rules('נרדם', 'src/app/words.ts')).toEqual([]);
  });

  it('keeps one term per thing (glossary)', () => {
    expect(rules('הוספה לוידג׳ט')).toContain('term');
    expect(rules('הוספה לווידג׳ט')).toEqual([]);
    expect(rules('קוד לשמרטף')).toContain('term');
    expect(rules('הטלפון נותק')).toContain('term');
    expect(rules('נשמר רק בטלפון הזה')).toContain('term');
    expect(rules('המכשיר נותק')).toEqual([]);
  });

  it('warns on "יש ל" + infinitive, plural imperative and "we", not on possession', () => {
    expect(rules('יש להסיר את הסימון')).toContain('yesh-le');
    expect(rules('יש לך 2 תובנות')).toEqual([]);
    expect(rules('נסו שוב בעוד רגע')).toContain('plural-imperative');
    expect(rules('אנחנו מתקשים לטעון')).toContain('we');
  });
});
