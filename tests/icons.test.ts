import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMOJI_ICON, iconKey, iconOf, splitIcons } from '../src/app/icons';
import { KIND_ICON, kindVariant } from '../src/app/labels';
import { CHEERFUL_ICONS, GENERIC_ICON, STANDARD_ICONS } from '../src/shared/medicines';
import { TUMMY_ICONS } from '../src/shared/activity';

// (F25) BabyLog's own icons: the map, the files and the list of emoji still waiting for a drawing stay together.

const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = `${d}/${f}`;
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
  });

/** Every pictographic character the app's code writes (comments left out), with where it is. */
function emojiInCode(): Map<string, string> {
  const seen = new Map<string, string>();
  for (const p of [...walk('src/app'), ...walk('src/shared')]) {
    for (const [i, line] of readFileSync(p, 'utf8').split('\n').entries()) {
      if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)) continue;
      for (const m of line.matchAll(/\p{Extended_Pictographic}/gu)) if (!seen.has(m[0])) seen.set(m[0], `${p}:${i + 1}`);
    }
  }
  return seen;
}

describe('own icons (F25)', () => {
  it('every icon in the map has its file, and every file is in the map', () => {
    const files = readdirSync('src/app/icons').map((f) => f.replace(/\.webp$/, ''));
    const ids = new Set([...Object.values(EMOJI_ICON), 'wake', 'formula']);
    for (const id of ids) expect(files, id).toContain(id);
    for (const f of files) expect(ids.has(f) || f === 'supplements' || f === 'carers' || f.startsWith('privacy'), f).toBe(true); // the variants' drawings
    for (const e of Object.keys(EMOJI_ICON)) expect(iconOf(e)?.url, e).toBeTruthy();
  });

  it('every emoji a parent can choose or a kind shows is drawn', () => {
    for (const e of [...CHEERFUL_ICONS, ...STANDARD_ICONS, GENERIC_ICON, ...TUMMY_ICONS, ...Object.values(KIND_ICON)]) {
      for (const ch of e.match(/\p{Extended_Pictographic}/gu) ?? []) expect(iconOf(ch), e).not.toBeNull();
    }
  });

  it('a new emoji in the code is drawn or on the missing list of the inventory', () => {
    const inv = readFileSync('docs/design/icons/INVENTORY.md', 'utf8');
    const waiting = inv.slice(inv.indexOf('## Not drawn'));
    const missing = [...emojiInCode()].filter(([e]) => !EMOJI_ICON[iconKey(e)] && !waiting.includes(e));
    expect(missing.map(([e, where]) => `${e} ${where}`)).toEqual([]);
  });

  it('no drawn emoji is written as plain text between tags in a screen (it would show as the iOS emoji)', () => {
    const raw: string[] = [];
    for (const p of walk('src/app').filter((f) => f.endsWith('.tsx'))) {
      for (const [i, line] of readFileSync(p, 'utf8').split('\n').entries()) {
        for (const m of line.matchAll(/>\s*([^<>{}]*\p{Extended_Pictographic}[^<>{}]*)</gu)) {
          for (const e of m[1]!.match(/\p{Extended_Pictographic}/gu) ?? []) if (EMOJI_ICON[iconKey(e)]) raw.push(`${e} ${p}:${i + 1}`);
        }
      }
    }
    expect(raw).toEqual([]);
  });

  it('the variants: the wake-up sun, the formula bottle, nursing on the right mirrored', () => {
    expect(iconOf('☀️')?.id).toBe('vitamin_d');
    expect(iconOf('☀')?.id).toBe('vitamin_d'); // an older medicine stored without U+FE0F
    expect(iconOf('☀️', 'wake')?.id).toBe('wake');
    expect(iconOf('🍼', kindVariant('bottle_formula'))?.id).toBe('formula');
    expect(iconOf('🍼', kindVariant('bottle_expressed'))?.id).toBe('bottle');
    expect(iconOf('🤱', kindVariant('feed_right'))).toMatchObject({ id: 'nursing_left', mirror: true });
    expect(iconOf('🤱', kindVariant('feed_left'))).toMatchObject({ id: 'nursing_left', mirror: false });
    expect(iconOf('🌙', 'wake')?.id).toBe('sleep'); // a variant changes only its own emoji
    // (owner, 13 Dec) the category "תוספים ותרופות" gets the dropper once it is drawn; until then the capsule. A medicine a
    // parent gave the capsule keeps it either way.
    const dropper = existsSync('src/app/icons/supplements.webp');
    expect(iconOf('💊', 'supplements')?.id).toBe(dropper ? 'supplements' : 'medicine');
    expect(iconOf('💊')?.id).toBe('medicine');
    expect(iconOf('🍓', 'supplements')?.id).toBe('strawberry');
    // (owner, 14 Dec) "מטפלים ובייביסיטר": the changing bag (batch 8, b2); 👶 alone stays the swaddled baby
    expect(iconOf('👶', 'carers')?.id).toBe('carers');
    expect(iconOf('👶')?.id).toBe('welcome');
    expect(iconOf('🦒')).toBeNull();
  });

  it('a text is cut around its drawn emoji, and the words stay', () => {
    expect(splitIcons('#7 · 🐞 באג · היום')).toEqual(['#7 · ', '🐞', ' באג · היום']);
    expect(splitIcons('💧💩')).toEqual(['', '💧', '', '💩', '']);
    expect(splitIcons('⚙️ הגדרות')).toEqual(['', '⚙️', ' הגדרות']);
    expect(splitIcons('🦒 ברוכים הבאים')).toEqual(['🦒 ברוכים הבאים']);
  });
});

// (consent, batch 10) every privacy card draws its own icon, the cloud included (☁️ has no drawing of its own)
import { CARDS } from '../src/app/privacyDoc';
describe('privacy icons', () => {
  it('each card and the heading resolve to their own drawing', () => {
    for (const c of CARDS) expect(iconOf(c.emo, c.v)?.id, c.title).toBe(c.v);
    expect(iconOf('📋', 'privacy')?.id).toBe('privacy');
    expect(iconOf('📋')?.id).toBe('tab_history'); // the History tab keeps its own
  });
});
