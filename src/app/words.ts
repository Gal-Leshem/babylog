import { type BabySex, DEFAULT_SETTINGS } from '../shared/types';

/**
 * Words about the baby that differ for a boy and a girl (owner): Hebrew verbs and adjectives agree with the baby. Everything
 * else in the app is neutral. Unknown (an older sheet) = boy, the wording the app used before.
 */
export interface BabyWords {
  fellAsleep: string;
  wokeUp: string;
  asleepFor: string;
  awakeFor: string;
  stillAsleep: string;
  sleepingNow: string;
  stillMarkedAsleep: string;
  /** the button that marks the wake-up from a toast */
  markAwake: string;
  slept: string;
  /** the noun: "התינוק" / "התינוקת" */
  baby: string;
  /** "התינוק אוכל" / "התינוקת אוכלת" */
  eats: string;
  /** "התינוק יהיה שוב רעב" / "התינוקת תהיה שוב רעבה" */
  hungryAgain: string;
  /** (owner, F19) "<name> בן / בת חודשיים" */
  aged: string;
  /** (owner, F19) "היום ה-67 שלו / שלה בעולם" */
  his: string;
  /** (owner, F12) "כמה זמן התינוק ער" / "התינוקת ערה" */
  awake: string;
  /** (owner, F12 card B) "התינוק צפוי להתעייף" / "התינוקת צפויה להתעייף" */
  tiredSoon: string;
  /** (owner, F24) the medicines tile before a dose: "עדיין לא קיבל" / "עדיין לא קיבלה" */
  notYetGot: string;
  /** (owner, 9 Dec) the medicines tile once everything due today is given: "קיבל הכל" / "קיבלה הכל" (with a star) */
  gotAll: string;
}

const BOY: BabyWords = {
  fellAsleep: 'נרדם',
  wokeUp: 'התעורר',
  asleepFor: 'ישן כבר',
  awakeFor: 'ער כבר',
  stillAsleep: 'עדיין ישן',
  sleepingNow: 'ישן עכשיו',
  stillMarkedAsleep: 'עדיין מסומן כישן',
  markAwake: 'לסמן שהתעורר',
  slept: 'ישן',
  baby: 'התינוק',
  eats: 'אוכל',
  hungryAgain: 'יהיה שוב רעב',
  aged: 'בן',
  his: 'שלו',
  awake: 'ער',
  tiredSoon: 'צפוי להתעייף',
  notYetGot: 'עדיין לא קיבל',
  gotAll: 'קיבל הכל',
};

const GIRL: BabyWords = {
  fellAsleep: 'נרדמה',
  wokeUp: 'התעוררה',
  asleepFor: 'ישנה כבר',
  awakeFor: 'ערה כבר',
  stillAsleep: 'עדיין ישנה',
  sleepingNow: 'ישנה עכשיו',
  stillMarkedAsleep: 'עדיין מסומנת כישנה',
  markAwake: 'לסמן שהתעוררה',
  slept: 'ישנה',
  baby: 'התינוקת',
  eats: 'אוכלת',
  hungryAgain: 'תהיה שוב רעבה',
  aged: 'בת',
  his: 'שלה',
  awake: 'ערה',
  tiredSoon: 'צפויה להתעייף',
  notYetGot: 'עדיין לא קיבלה',
  gotAll: 'קיבלה הכל',
};

export const babyWords = (sex: BabySex | undefined): BabyWords => (sex === 'girl' ? GIRL : BOY);

/** (owner, F19) The baby's name as the parents saved it; the default name ("התינוק") follows the sex ("התינוקת"). */
export const babyCalled = (name: string | undefined, sex: BabySex | undefined): string =>
  name && name !== DEFAULT_SETTINGS.babyName ? name : babyWords(sex).baby;

/**
 * (feedback #14, owner 7 Dec) In the insights the baby is called by name when one is saved ("אתמול נועה ישנה..."), otherwise
 * "התינוק" / "התינוקת". A name with Latin letters is isolated, so the Hebrew around it keeps its order.
 */
export const insightWords = (name: string | undefined, sex: BabySex | undefined): BabyWords => {
  const called = babyCalled(name?.trim(), sex);
  return { ...babyWords(sex), baby: /[A-Za-z]/.test(called) ? `\u2068${called}\u2069` : called };
};
