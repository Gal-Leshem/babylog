import { formatLocal, addDays, dayStart, localDate } from '../shared/tz';
import type { WidgetLine } from '../shared/widget';
import { hm } from './labels';
import { type AllData, type Question, questionState } from './questions';

/**
 * (F33, owner 21 Dec 2026) The short form of an insight for the iPhone widget: a gray head and a bold answer, as on the card
 * (for example "ההאכלה הבאה צפויה" / "בסביבות 10:40"). The widget cannot work anything out, so an answer that changes with the
 * clock carries `until`: the next feed's time is over an hour after it; a "today" count after 3 hours or at midnight, whichever
 * comes first (a phone with the app open writes it again every hour, so it stays while the app is in use). Comparisons are with this family's own days only, as on the cards.
 */
const hhmm = (t: number) => formatLocal(t).slice(11, 16);
/** minutes after midnight (may pass 24:00) -> 'HH:MM' */
const clockOf = (m: number) => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
const withUnit = (min: number) => (min < 60 ? `${Math.round(min)} דק׳` : `${hm(min)} שעות`);
const trendWord = (t: 'more' | 'less' | 'same') => (t === 'more' ? 'יותר מהרגיל' : t === 'less' ? 'פחות מהרגיל' : 'כמו ביום רגיל');
const HOUR = 60 * 60_000;

const UNUSUAL_SHORT: Record<'feeds' | 'wet' | 'poop' | 'night' | 'bottleMl', [string, string]> = {
  feeds: ['יותר האכלות', 'פחות האכלות'],
  wet: ['יותר פיפי', 'פחות פיפי'],
  poop: ['יותר קקי', 'פחות קקי'],
  night: ['לילה ארוך מהרגיל', 'לילה קצר מהרגיל'],
  bottleMl: ['יותר מ״ל', 'פחות מ״ל'],
};

/** The head and the answer of one question with enough data, or null when it has none now. */
export function widgetLine(q: Question, a: AllData, now: number): WidgetLine | null {
  if (q.fits === false || !questionState(q, a, undefined).ready) return null;
  const r = a.ins;
  const m = a.more;
  // a count of today: true until the next entry, and over at midnight; shown for 3 hours unless a phone writes it again
  const today = Math.min(dayStart(addDays(localDate(now), 1)), now + 3 * HOUR);
  const line = (head: string, v: string, until?: number): WidgetLine => ({ id: q.id, cat: q.cat, q: head, v, ...(until ? { until } : {}) });
  switch (q.id) {
    case 'gaps': {
      const g = r.feedGaps;
      if (!g) return null;
      return line('רווח רגיל בין האכלות', g.day && g.night ? `ביום ${withUnit(g.day.median)} · בלילה ${withUnit(g.night.median)}` : `${withUnit(g.all.median)} בדרך כלל`);
    }
    case 'night': {
      const n = r.nightSleep;
      if (!n) return null;
      const from = n.startLow === n.startHigh ? `מ-${clockOf(n.startLow)}` : `מתחיל בין ${clockOf(n.startLow)} ל-${clockOf(n.startHigh)}`;
      return line('הרצף הארוך בלילה', `בדרך כלל ${withUnit(n.longest.median)}, ${from}`);
    }
    case 'poop':
      return line('קקי אחרי האכלה', r.poopAfterFeed ? `כ-${r.poopAfterFeed.lagMin} דק׳ אחרי תחילתה` : 'אין קשר ברור');
    case 'feedsToday': {
      const f = m.feedsToday;
      return f && line('האכלות היום', `${f.today} עד עכשיו · ${trendWord(f.trend)}`, today);
    }
    case 'nextFeed': {
      const n = m.nextFeed;
      if (!n || n.last === null || n.at + HOUR < now) return null;
      return line(q.q.includes('ההאכלה') ? 'ההאכלה הבאה צפויה' : 'ההנקה הבאה צפויה', `בסביבות ${hhmm(n.at)}`, Math.min(n.at + HOUR, now + 23 * HOUR));
    }
    case 'sides': {
      const s = m.sides;
      if (!s) return null;
      const right = Math.round((s.right / (s.left + s.right)) * 100);
      return line('ימין ושמאל', `${Math.abs(right - 50) <= 10 ? 'כמעט שווה' : right > 50 ? 'יותר ימין' : 'יותר שמאל'} · ימין ${right}%`);
    }
    case 'nursingLength': {
      const n = m.nursingLength;
      return n && line('אורך הנקה', `כ-${n.usual.median} דק׳ בדרך כלל`);
    }
    case 'cluster': {
      const c = m.cluster;
      if (!c) return null;
      const hours = c.from === c.to ? `בסביבות ${clockOf(c.from)}` : `בין ${clockOf(c.from)} ל-${clockOf(c.to)}`;
      return line('הנקות צפופות', c.days === 0 ? 'ההאכלות סדירות' : c.days <= 2 ? `מדי פעם, ${hours}` : `יש נטייה, ${hours}`);
    }
    case 'bottlesToday': {
      const b = m.bottlesToday;
      if (!b) return null;
      const ml = b.ml && b.ml.today > 0 ? ` · ${b.ml.today} מ״ל` : '';
      return line('בקבוקים היום', `${b.count.today} ${b.count.today === 1 ? 'בקבוק' : 'בקבוקים'}${ml}`, today);
    }
    case 'bottleSize': {
      const list = m.bottleSize;
      if (!list?.length) return null;
      return line('גודל בקבוק רגיל', list.map((b) => `${b.usual} מ״ל ${b.kind === 'formula' ? 'תמ״ל' : 'חלב שאוב'}`).join(' · '));
    }
    case 'bottleShare': {
      const b = m.bottleShare;
      return b && line('האכלות עם בקבוק', `${b.withBottle} מתוך ${b.total} ב-7 ימים`);
    }
    case 'nightTrend': {
      const n = m.nightTrend;
      if (!n) return null;
      return line('הרצף בלילה', `${n.trend === 'more' ? 'מתארך' : n.trend === 'less' ? 'מתקצר' : 'בערך אותו דבר'} · אחרון ${hm(n.nights[n.nights.length - 1]!)}`);
    }
    case 'sleepDay': {
      const s = m.sleepDay;
      return s && line('שינה ביממה', `בדרך כלל ${hm(s.usual.median)} · אתמול ${hm(s.yesterday)}`);
    }
    case 'awake': {
      const w = m.awake?.all;
      return w ? line('זמן ערות ביום', `כ-${withUnit(w.median)} בדרך כלל`) : null;
    }
    case 'tired': {
      const t = m.tired;
      if (!t || t.state !== 'range' || t.to <= now) return null;
      return line('עייפות צפויה', t.from === t.to ? `בסביבות ${hhmm(t.from)}` : `בין ${hhmm(t.from)} ל-${hhmm(t.to)}`, t.to);
    }
    case 'nightStart': {
      const n = m.nightStart;
      return n && line('שנת הלילה מתחילה', `בסביבות ${clockOf(n.median)}`);
    }
    case 'lastPoop': {
      const l = m.lastPoop;
      return l && line('הקקי האחרון', `ב-${hhmm(l.last)}${l.trend === 'more' ? ' · יותר זמן מהרגיל' : ''}`);
    }
    case 'diapersToday': {
      const d = m.diapersToday;
      return d && line('חיתולים היום', `${d.wet.today} פיפי · ${d.poop.today} קקי`, today);
    }
    case 'unusual': {
      const u = m.unusual;
      if (!u) return null;
      const first = u.notes[0];
      return line('היום לעומת הרגיל', !first ? 'דומה לרגיל' : `${UNUSUAL_SHORT[first.what][first.trend === 'more' ? 0 : 1]}${u.notes.length > 1 ? ` ועוד ${u.notes.length - 1}` : ''}`, today);
    }
    default:
      return null;
  }
}

/** The lines of the marked questions, in the order they were marked (a question with no answer now is left out). */
export function widgetLines(ids: readonly string[], questions: readonly Question[], a: AllData, now: number): WidgetLine[] {
  const out: WidgetLine[] = [];
  for (const id of ids) {
    const q = questions.find((x) => x.id === id);
    const l = q && widgetLine(q, a, now);
    if (l) out.push(l);
  }
  return out;
}

/** What is compared to decide whether to write again: the words, not the clock fields. */
export const widgetSig = (lines: readonly WidgetLine[]): string => JSON.stringify(lines.map((l) => [l.id, l.q, l.v]));
