/**
 * (owner, F17 step 2, 7 Dec 2026) The words of the "ביקור רופא" report, built once from the numbers (`src/shared/visit-report.ts`)
 * and used by the screen and, next, by the copy as text. Counts and the family's own medians only: never a norm or a verdict.
 */
import type { Spread } from '../shared/insights';
import { addDays } from '../shared/tz';
import type { VisitReport } from '../shared/visit-report';
import { SHORT_WAKING_MIN, VISIT_MIN_NIGHTS } from '../shared/visit-report';
import { KIND_LABEL, hm } from './labels';

export interface VisitRow {
  id: string;
  label: string;
  /** a medicine's own emoji, shown after its name (feedback #17) */
  icon?: string;
  value: string;
  sub?: string;
  /** not enough data yet: the value says what is missing */
  waiting?: boolean;
}
export interface VisitSection {
  tone: 'feed' | 'wet' | 'sleep' | 'meds';
  icon: string;
  title: string;
  rows: VisitRow[];
}

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const dm = (d: string) => ({ d: Number(d.slice(8, 10)), m: Number(d.slice(5, 7)), y: Number(d.slice(0, 4)) });

/** "מ-1 עד 7 בדצמבר", "מ-28 בנובמבר עד 7 בדצמבר", "ב-7 בדצמבר" (one day). */
export function rangeText(from: string, to: string): string {
  const a = dm(from);
  const b = dm(to);
  if (from === to) return `ב-${b.d} ב${MONTHS[b.m - 1]}`;
  if (a.m === b.m && a.y === b.y) return `מ-${a.d} עד ${b.d} ב${MONTHS[b.m - 1]}`;
  return `מ-${a.d} ב${MONTHS[a.m - 1]}${a.y !== b.y ? ` ${a.y}` : ''} עד ${b.d} ב${MONTHS[b.m - 1]}`;
}

// (review) rounded first: 59.6 minutes is "1:00 שעות", not "60 דק׳"
const time = (min: number) => (Math.round(min) < 60 ? `${Math.round(min)} דק׳` : `${hm(min)} שעות`);
const usual = (s: Spread, f: (n: number) => string = String) => `בדרך כלל ${f(s.median)}`;
const between = (s: Spread, f: (n: number) => string = String) => (s.low === s.high ? undefined : `בין ${f(s.low)} ל-${f(s.high)}`);
const betweenTime = (s: Spread) =>
  s.low === s.high ? undefined : Math.round(s.high) < 60 ? `בין ${Math.round(s.low)} ל-${Math.round(s.high)} דק׳` : Math.round(s.low) < 60 ? `בין ${time(s.low)} ל-${time(s.high)}` : `בין ${hm(s.low)} ל-${hm(s.high)} שעות`;
/** (feedback #18) said beside every nursing length: it comes from the presses, not a timer */
export const NURSING_ESTIMATE = 'לפי הזמן בין הלחיצות, הערכה בלבד';
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ') || undefined;

/** "היום בסביבות השעה 07:40", "אתמול ...", "ב-5 בדצמבר ..." */
export function whenText(local: string, today: string): string {
  const d = local.slice(0, 10);
  const at = `בסביבות השעה ${local.slice(11, 16)}`;
  if (d === today) return `היום ${at}`;
  if (d === addDays(today, -1)) return `אתמול ${at}`;
  return `${rangeText(d, d)} ${at}`;
}

const waitNights = (n: number): VisitRow['value'] => `צריך לפחות ${VISIT_MIN_NIGHTS} לילות (יש ${n})`;

export function visitSections(r: VisitReport, today: string, opts: { nursing: boolean }): VisitSection[] {
  const none = 'אין רישום';
  const feed: VisitRow[] = [
    r.feeds ? { id: 'feeds', label: 'האכלות ביום', value: usual(r.feeds), sub: between(r.feeds) } : { id: 'feeds', label: 'האכלות ביום', value: none, waiting: true },
  ];
  if (r.gap) feed.push({ id: 'gap', label: 'רווח בין האכלות', value: usual(r.gap, time), sub: betweenTime(r.gap) });
  // (feedback #18) beside the length, how it is worked out and that it is not exact (also in the copied text)
  if (opts.nursing && r.side)
    feed.push({ id: 'side', label: 'הנקה', value: `כ-${r.side.median} דק׳ בכל צד`, sub: join(between(r.side, (n) => `${n}`)?.concat(' דק׳'), NURSING_ESTIMATE) });
  if (r.bottles) {
    // (7 Dec) bottles on only some days: "בדרך כלל 0 ביום" would hide them; say on how many days instead
    const daily = r.bottles.perDay.median >= 1;
    const ml = r.bottles.mlPerDay ? `בדרך כלל ${r.bottles.mlPerDay.median} מ״ל ביום${daily ? '' : ' עם בקבוק'}` : undefined;
    const un = r.bottles.unmeasured ? `ועוד ${r.bottles.unmeasured} ללא מדידה בתקופה` : undefined;
    feed.push(
      daily
        ? { id: 'bottles', label: 'בקבוקים ביום', value: usual(r.bottles.perDay), sub: join(between(r.bottles.perDay), ml, un) }
        : { id: 'bottles', label: 'בקבוקים', value: `ב-${r.bottles.days} מתוך ${r.days} ימים`, sub: join(ml, un) },
    );
  }
  feed.push(
    r.nightFeeds.perNight
      ? { id: 'nightFeeds', label: 'האכלות בלילה', value: usual(r.nightFeeds.perNight), sub: join(between(r.nightFeeds.perNight), '19:00 עד 07:00') }
      : { id: 'nightFeeds', label: 'האכלות בלילה', value: waitNights(r.nightFeeds.n), waiting: true },
  );

  const wet: VisitRow[] = [
    r.wet ? { id: 'wet', label: `${KIND_LABEL.wet} ביום`, value: usual(r.wet), sub: between(r.wet) } : { id: 'wet', label: `${KIND_LABEL.wet} ביום`, value: none, waiting: true },
    r.poop ? { id: 'poop', label: `${KIND_LABEL.poop} ביום`, value: usual(r.poop), sub: between(r.poop) } : { id: 'poop', label: `${KIND_LABEL.poop} ביום`, value: none, waiting: true },
  ];
  if (r.lastPoop) wet.push({ id: 'lastPoop', label: `ה${KIND_LABEL.poop} האחרון`, value: whenText(r.lastPoop, today) });

  const n = r.nights;
  const sleep: VisitRow[] = [
    r.sleep ? { id: 'sleep', label: 'שינה ביממה', value: usual(r.sleep, time), sub: betweenTime(r.sleep) } : { id: 'sleep', label: 'שינה ביממה', value: none, waiting: true },
    n.longest
      ? { id: 'longest', label: 'הרצף הארוך בלילה', value: usual(n.longest, time), sub: betweenTime(n.longest) }
      : { id: 'longest', label: 'הרצף הארוך בלילה', value: waitNights(n.n), waiting: true },
    n.wakings
      ? {
          id: 'wakings',
          label: 'התעוררויות בלילה',
          value: usual(n.wakings),
          sub: join(between(n.wakings), n.shortWakings ? `מתוכן ${n.shortWakings} קצרות מ-${SHORT_WAKING_MIN} דק׳ בתקופה` : undefined),
        }
      : { id: 'wakings', label: 'התעוררויות בלילה', value: waitNights(n.n), waiting: true },
  ];

  const meds: VisitRow[] = r.medicines.map((m) => ({
    id: `med-${m.id}`,
    label: m.name,
    icon: m.icon,
    value: m.daily ? `ניתן ב-${m.days} מתוך ${r.days} ימים` : m.doses ? `${m.doses} מנות בתקופה` : 'לא ניתן בתקופה',
    sub: !m.daily && m.doses ? `ב-${m.days} ימים` : undefined,
  }));
  // (owner, 8 Dec) like bottles: not every day -> on how many days, with the usual minutes on those days; none -> missing
  if (r.tummy) {
    const t = r.tummy;
    meds.push(
      !t.minutesOnDays
        ? { id: 'tummy', label: KIND_LABEL.tummy, value: none, waiting: true }
        : t.times.median >= 1
          ? { id: 'tummy', label: KIND_LABEL.tummy, value: usual(t.times, (x) => (x === 1 ? 'פעם אחת' : `${x} פעמים`)), sub: `${t.minutes.median} דק׳ ביום` }
          : { id: 'tummy', label: KIND_LABEL.tummy, value: `ב-${t.days} מתוך ${r.days} ימים`, sub: `בדרך כלל ${t.minutesOnDays.median} דק׳ ביום עם זמן בטן` },
    );
  }

  const out: VisitSection[] = [
    { tone: 'feed', icon: '🍼', title: 'האכלה', rows: feed },
    { tone: 'wet', icon: '💧', title: 'חיתולים', rows: wet },
    { tone: 'sleep', icon: '🌙', title: 'שינה', rows: sleep },
  ];
  if (meds.length) out.push({ tone: 'meds', icon: '💊', title: r.medicines.length === 0 ? 'פעילות' : r.tummy ? 'תוספים, תרופות ופעילויות' : 'תוספים ותרופות', rows: meds });
  return out;
}

/**
 * (owner, F17 step 3, 7 Dec 2026) The report and the questions as plain text, for a note or a message before the visit (one
 * copy button). The same rows as the screen; a row still waiting for data ("צריך לפחות 4 לילות") is left out, as is a
 * section with no row left. `title`: "לקראת הביקור", with the age line when the date of birth is set.
 */
export function visitCopyText(o: { title: string; report: VisitReport; sections: readonly VisitSection[]; questions: readonly string[] }): string {
  const { report: r } = o;
  const out = [o.title, `${rangeText(r.from, r.to)} ${r.to.slice(0, 4)} (יש רישום ב-${r.daysWithEntries} מתוך ${r.days} ימים)`, ''];
  // (review) a question that starts in Latin letters would make its line left-to-right in a note or a chat: an RLM first
  if (o.questions.length) out.push('❓ שאלות', ...o.questions.map((q) => `\u200F• ${q}`), '');
  for (const s of o.sections) {
    const rows = s.rows.filter((x) => !x.waiting);
    if (!rows.length) continue;
    out.push(`${s.icon} ${s.title}`, ...rows.map((x) => `• ${x.label}: ${x.value}${x.sub ? ` (${x.sub})` : ''}`), '');
  }
  out.push('נרשם ע״י ההורים. ״בדרך כלל״ הוא האמצע של הימים, ״בין״ הוא חצי הימים האמצעיים.');
  return out.join('\n');
}
