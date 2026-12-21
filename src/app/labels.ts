import { type Bottle, type BottleKind, eaten, parseBottle } from '../shared/bottle';
import type { IconVariant } from './icons';
import { DEFAULT_TUMMY_ICON, TUMMY_ICONS, activityDetail, minutesText, parseActivity } from '../shared/activity';
import { DEFAULT_PUMP_ICON, PUMP_ICONS, type PumpSide, parsePump, pumpAmountText } from '../shared/pump';
import { eventTime } from '../shared/domain';
import { addDays, formatLocal, parseLocal } from '../shared/tz';
import { type Medicine, VITAMIN_D_ID } from '../shared/medicines';
import type { BabyEvent, EventType } from '../shared/types';

/** The seven things a parent can record, as shown on buttons and in the add/edit form. */
export type Kind = 'feed_left' | 'feed_right' | 'wet' | 'poop' | 'both' | 'sleep' | 'vitamin_d' | 'medicine' | 'bottle_expressed' | 'bottle_formula' | 'tummy' | 'pump_left' | 'pump_right' | 'pump_both' | 'other';

export const KIND_LABEL: Record<Kind, string> = {
  feed_left: 'הנקה שמאל',
  feed_right: 'הנקה ימין',
  wet: 'פיפי',
  poop: 'קקי',
  both: 'פיפי + קקי',
  sleep: 'שינה',
  vitamin_d: 'ויטמין D',
  medicine: 'תרופה',
  bottle_expressed: 'בקבוק חלב שאוב',
  bottle_formula: 'בקבוק תמ״ל',
  tummy: 'זמן בטן',
  // (owner, F30) pumping, by side
  pump_left: 'שאיבה שמאל',
  pump_right: 'שאיבה ימין',
  pump_both: 'שאיבה משני הצדדים',
  // a type this version does not know yet (written by a newer phone): a neutral word, never another type's (F21)
  other: 'רישום',
};

export const KIND_ICON: Record<Kind, string> = {
  feed_left: '🤱',
  feed_right: '🤱',
  wet: '💧',
  poop: '💩',
  both: '💧💩',
  sleep: '🌙',
  vitamin_d: '☀️',
  medicine: '💊',
  bottle_expressed: '🍼',
  bottle_formula: '🍼',
  tummy: DEFAULT_TUMMY_ICON,
  // (owner, F30) one drawing: the right side mirrors it, both sides are the drawing and its mirror side by side
  pump_left: DEFAULT_PUMP_ICON,
  pump_right: DEFAULT_PUMP_ICON,
  pump_both: DEFAULT_PUMP_ICON + DEFAULT_PUMP_ICON,
  other: '📝',
};

/** (owner, F21) each phone picks its own icon for tummy time (Settings); one of the offered ones, else the default */
export function setTummyIcon(icon: string | undefined): void {
  KIND_ICON.tummy = icon && (TUMMY_ICONS as readonly string[]).includes(icon) ? icon : DEFAULT_TUMMY_ICON;
}

/** (owner, F30) each phone picks its own drawing for pumping (Settings); one of the offered ones, else the default */
export function setPumpIcon(icon: string | undefined): void {
  const i = icon && (PUMP_ICONS as readonly string[]).includes(icon) ? icon : DEFAULT_PUMP_ICON;
  KIND_ICON.pump_left = i;
  KIND_ICON.pump_right = i;
  KIND_ICON.pump_both = i + i;
}

export const pumpKind = (s: PumpSide): Kind => (s === 'left' ? 'pump_left' : s === 'right' ? 'pump_right' : 'pump_both');
export const pumpSideOf = (k: Kind): PumpSide | null => (k === 'pump_left' ? 'left' : k === 'pump_right' ? 'right' : k === 'pump_both' ? 'both' : null);

/** The kinds offered as chips in the add/edit form (a medicine dose is picked by medicine; bottles only when the family uses them). */
export const KINDS = (Object.keys(KIND_LABEL) as Kind[]).filter((k) => k !== 'medicine' && k !== 'other');

export const bottleKindOf = (k: Kind): BottleKind | null => (k === 'bottle_expressed' ? 'expressed' : k === 'bottle_formula' ? 'formula' : null);
export const kindOfBottle = (b: BottleKind): Kind => (b === 'expressed' ? 'bottle_expressed' : 'bottle_formula');

/** What the baby ate, "90 מ״ל" (short, so a list row stays on one line; the edit form shows given and left). */
export function bottleAmountText(b: Bottle): string {
  const ml = eaten(b);
  return ml === null ? 'ללא מדידה' : `${ml} מ״ל`;
}

/** (owner, F22) ml of a day beside its bottles without an amount: "180 (ועוד 2 ללא מדידה)"; "ללא מדידה" when none was measured. */
export function mlWithUnmeasured(ml: number, unmeasured: number, bottles: number): string {
  if (!unmeasured) return String(ml);
  if (unmeasured === bottles) return 'ללא מדידה';
  return `${ml} (ועוד ${unmeasured === 1 ? 'בקבוק' : unmeasured} ללא מדידה)`;
}

export function kindOf(e: Pick<BabyEvent, 'type' | 'detail'>): Kind {
  if (e.type === 'feed') return e.detail === 'right' ? 'feed_right' : 'feed_left';
  if (e.type === 'diaper') return e.detail === 'poop' ? 'poop' : e.detail === 'both' ? 'both' : 'wet';
  if (e.type === 'bottle') return e.detail.startsWith('expressed') ? 'bottle_expressed' : 'bottle_formula';
  if (e.type === 'sleep' || e.type === 'medicine' || e.type === 'vitamin_d') return e.type;
  if (e.type === 'activity') return 'tummy';
  if (e.type === 'pump') return pumpKind(parsePump(e.detail)?.side ?? 'both');
  // (F21) an unknown type showed as vitamin D on a phone a version behind: now a neutral "רישום"
  return 'other';
}

/**
 * (owner, F24) The colour family of a kind by day: a button's tint and its icon's circle, and the circle behind the icon in
 * the recent list. Both nursing sides share one; "wake" is the morning colour of a wake-up. Night ignores it.
 */
export type Tone = 'feed' | 'bottle' | 'wet' | 'poop' | 'both' | 'sleep' | 'wake' | 'meds' | 'tummy' | 'pump' | 'other';
export function toneOf(k: Kind): Tone {
  switch (k) {
    case 'feed_left':
    case 'feed_right':
      return 'feed';
    case 'bottle_expressed':
    case 'bottle_formula':
      return 'bottle';
    case 'wet':
    case 'poop':
    case 'both':
    case 'sleep':
    case 'tummy':
    case 'other':
      return k;
    case 'vitamin_d':
    case 'medicine':
      return 'meds';
    case 'pump_left':
    case 'pump_right':
    case 'pump_both':
      return 'pump';
  }
}

export function fromKind(k: Kind): { type: EventType; detail: string } {
  switch (k) {
    case 'feed_left':
      return { type: 'feed', detail: 'left' };
    case 'feed_right':
      return { type: 'feed', detail: 'right' };
    case 'wet':
      return { type: 'diaper', detail: 'wet' };
    case 'poop':
      return { type: 'diaper', detail: 'poop' };
    case 'both':
      return { type: 'diaper', detail: 'both' };
    case 'sleep':
      return { type: 'sleep', detail: '' };
    case 'vitamin_d':
      return { type: 'vitamin_d', detail: '' };
    case 'medicine':
      return { type: 'medicine', detail: '' };
    // the amount is added by whoever logs it (the default of the kind, or what was picked)
    case 'bottle_expressed':
      return { type: 'bottle', detail: 'expressed' };
    case 'bottle_formula':
      return { type: 'bottle', detail: 'formula' };
    // the minutes are added by whoever logs it
    case 'tummy':
      return { type: 'activity', detail: activityDetail({ id: 'tummy', minutes: 1 }) };
    // (F30) the amount is added later
    case 'pump_left':
      return { type: 'pump', detail: 'left' };
    case 'pump_right':
      return { type: 'pump', detail: 'right' };
    case 'pump_both':
      return { type: 'pump', detail: 'both' };
    // never offered as a choice; editing such an entry keeps its type, which the server refuses if it does not know it either
    case 'other':
      return { type: 'other' as EventType, detail: '' };
  }
}

/** The medicine a dose belongs to (vitamin D by its own type), if it is still in the list. */
const medicineOf = (e: BabyEvent, meds: readonly Medicine[]) =>
  e.type === 'vitamin_d' ? meds.find((m) => m.id === VITAMIN_D_ID) : e.type === 'medicine' ? meds.find((m) => m.id === e.detail) : undefined;
/** Medicine doses show the medicine's own name and icon; a bottle shows its amount. */
export const eventLabel = (e: BabyEvent, meds: readonly Medicine[] = []): string => {
  const b = e.type === 'bottle' ? parseBottle(e.detail) : null;
  const a = e.type === 'activity' ? parseActivity(e.detail) : null;
  if (a) return `${KIND_LABEL.tummy} · ${minutesText(a.minutes)}`;
  const p = e.type === 'pump' ? parsePump(e.detail) : null;
  if (p) return pumpAmountText(p) ? `${KIND_LABEL[kindOf(e)]} · ${pumpAmountText(p)}` : KIND_LABEL[kindOf(e)];
  // (F22) a bottle without an amount: its kind alone ("בקבוק תמ״ל")
  return b ? (b.given === null ? KIND_LABEL[kindOf(e)] : `${KIND_LABEL[kindOf(e)]} · ${bottleAmountText(b)}`) : (medicineOf(e, meds)?.name ?? KIND_LABEL[kindOf(e)]);
};
export const eventIcon = (e: BabyEvent, meds: readonly Medicine[] = []): string => medicineOf(e, meds)?.icon ?? KIND_ICON[kindOf(e)];
/** (F25) Which drawing a kind's emoji takes where one emoji has two: the formula bottle, nursing on the right (mirrored). */
export const kindVariant = (k: Kind): IconVariant | undefined =>
  k === 'bottle_formula' ? 'formula' : k === 'feed_right' || k === 'pump_right' ? 'right' : k === 'pump_both' ? 'pair' : undefined;

export const FILTERS: { id: 'all' | EventType; label: string }[] = [
  { id: 'all', label: 'הכל' },
  { id: 'feed', label: 'הנקה' },
  { id: 'diaper', label: 'חיתולים' },
  { id: 'sleep', label: 'שינה' },
  { id: 'vitamin_d', label: 'תוספים ותרופות' }, // (owner, 13 Dec) supplements first; F24 "תרופות ותוספים", before "ויטמין D ותרופות"
  // (F21) shown only while tummy time is on, or when the days shown hold some
  { id: 'activity', label: 'פעילות' }, // (owner, 6 Dec) was "זמן בטן"
  // (F30) shown only while pumping is on, or when the days shown hold some
  { id: 'pump', label: 'שאיבה' },
];

export type FilterId = (typeof FILTERS)[number]['id'];

/**
 * (owner, F24, 6 Dec) The history filters are toggles, several kinds together: none on is "הכל"; "הכל" turns every kind off;
 * a kind turns on and off; the last kind turned off is "הכל" again.
 */
export function toggleFilter(on: readonly FilterId[], id: FilterId): FilterId[] {
  if (id === 'all') return [];
  return on.includes(id) ? on.filter((x) => x !== id) : [...on, id];
}

/** An entry is shown under a filter: "האכלה" holds nursing and bottles (F18), "תוספים ותרופות" every medicine. */
export function inFilter(on: readonly FilterId[], e: Pick<BabyEvent, 'type'>): boolean {
  return on.length === 0 || on.some((f) => f === e.type || (f === 'vitamin_d' && e.type === 'medicine') || (f === 'feed' && e.type === 'bottle'));
}

const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

/** 'YYYY-MM-DD' -> '14 בנובמבר 2026' */
export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${d} ב${MONTHS[m - 1]} ${y}`;
}

/**
 * (owner) The baby's age on `today`, from the date of birth (both 'YYYY-MM-DD'), in words: "12 ימים", "חודש ו-5 ימים",
 * "חודשיים ויומיים", "שנה ו-3 חודשים". Months are calendar months (born on the 14th: a month more on every 14th). Neutral
 * words (no "בן" / "בת"). Empty when the date is missing or after today.
 */
export function ageText(birth: string | undefined, today: string): string {
  const a = ageParts(birth, today);
  if (!a) return '';
  const { months, days } = a;
  const n = (k: number, one: string, two: string, many: string) => (k === 1 ? one : k === 2 ? two : `${k} ${many}`);
  const and = (s: string) => (/^\d/.test(s) ? ` ו-${s}` : ` ו${s}`);
  const dayWords = (k: number) => n(k, 'יום אחד', 'יומיים', 'ימים');
  if (months === 0) return days === 0 ? 'היום הראשון' : dayWords(days);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const monthWords = (k: number) => n(k, 'חודש', 'חודשיים', 'חודשים');
  if (years === 0) return monthWords(months) + (days ? and(dayWords(days)) : '');
  return n(years, 'שנה', 'שנתיים', 'שנים') + (rest ? and(monthWords(rest)) : '');
}

/** (owner) On the day the baby turns a whole number of months ("חודשיים", "שנה ו-3 חודשים"): those words; otherwise ''. */
export function monthDayText(birth: string | undefined, today: string): string {
  const a = ageParts(birth, today);
  return a && a.months > 0 && a.days === 0 ? ageText(birth, today) : '';
}

/** (owner, F19) The day of the baby's life on `today`: 1 on the day of birth; null when the date is missing or after today. */
export function lifeDay(birth: string | undefined, today: string): number | null {
  if (!birth || birth > today) return null;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${birth}T00:00:00Z`)) / 86_400_000) + 1;
}

/** Whole calendar months and the days after them, from the date of birth to `today`; null when missing or after today. */
function ageParts(birth: string | undefined, today: string): { months: number; days: number } | null {
  if (!birth || birth > today) return null;
  const [by, bm, bd] = birth.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  // the day k full months were reached (clamped to the month's length: born on the 31st, a month on 28 or 29 February)
  const anchor = (k: number) => {
    const y = by + Math.floor((bm - 1 + k) / 12);
    const m = ((bm - 1 + k) % 12) + 1;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Date.UTC(y, m - 1, Math.min(bd, last));
  };
  const now = Date.UTC(ty, tm - 1, td);
  let months = (ty - by) * 12 + (tm - bm);
  if (anchor(months) > now) months -= 1;
  const days = Math.round((now - anchor(months)) / 86_400_000);
  return { months, days };
}

/** 'YYYY-MM-DD' -> 'יום ראשון, 14 בנובמבר' */
export function dayHeading(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `יום ${WEEKDAYS[wd]}, ${d} ב${MONTHS[m - 1]}`;
}

/** Relative name for a date: היום / אתמול / otherwise the heading. */
export function dayName(date: string, today: string): string {
  if (date === today) return 'היום';
  if (date === addDays(today, -1)) return 'אתמול';
  return dayHeading(date);
}

/** Minutes -> H:MM */
export function hm(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

export const timeOf = (local: string): string => local.slice(11);

/** Shown time of an event row: start, or start–end for a finished sleep. */
export function eventTimeText(e: BabyEvent): string {
  if (e.type === 'sleep') {
    if (e.start && e.end) return `${timeOf(e.start)}–${timeOf(e.end)}`;
    if (e.start) return `${timeOf(e.start)}–…`;
    return `…–${timeOf(e.end)}`;
  }
  return timeOf(e.start);
}

export function sleepDurationText(e: BabyEvent): string {
  if (!e.start || !e.end) return '';
  return hm((parseLocal(e.end) - parseLocal(e.start)) / 60_000);
}

/** True when the event was entered well after it happened. */
export function isBackfilled(e: BabyEvent): boolean {
  if (!e.created) return false;
  const at = eventTime(e);
  return !Number.isNaN(at) && parseLocal(e.created) - at > 10 * 60_000;
}

export const nowLocal = (now = Date.now()): string => formatLocal(now);

const ERRORS: Record<string, string> = {
  invalid_event: 'משהו ברישום לא תקין. אפשר לפתוח אותו ולבדוק.',
  not_found: 'הרישום לא נמצא, אולי נמחק במכשיר השני',
  sleep_already_open: 'כבר יש שינה פתוחה, צריך לסגור אותה קודם',
  bad_request: 'משהו ברישום לא תקין. אפשר לפתוח אותו ולבדוק.',
  unauthorized: 'המכשיר הזה כבר לא מחובר ליומן',
};

const DETAILS: [RegExp, string][] = [
  [/end is before start/, 'שעת ההתעוררות לפני שעת ההירדמות'], // (owner) only a sleep has an end
  [/start is in the future/, 'השעה בעתיד'],
  [/end is in the future/, 'שעת הסיום בעתיד'],
  [/not a valid time/, 'השעה לא קיימת'],
  [/note too long/, 'ההערה ארוכה מדי'],
];

/** (owner, copy stage 3) The banner of a change the server refused for good: the engine keeps "<error>: <detail>"; a parent reads Hebrew. */
export function rejectedText(lastError: string): string {
  const at = lastError.indexOf(': ');
  const t = at < 0 ? errorText(lastError) : errorText(lastError.slice(0, at), lastError.slice(at + 2));
  return `שינוי אחד לא נשמר: ${t}${t.endsWith('.') ? '' : '.'}`;
}

export function errorText(error: string, detail?: string): string {
  const hit = detail ? DETAILS.find(([re]) => re.test(detail)) : undefined;
  return hit ? hit[1] : (ERRORS[error] ?? 'השרת לא קיבל את הבקשה');
}
