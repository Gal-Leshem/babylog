/**
 * (owner, F12, 4 Dec 2026) The public sources behind "כמה זמן ערות בין שינה לשינה?", shown with their links in its "מה זה אומר?".
 * Rules as for tummy time (`tummy-sources.ts`): authoritative sources only, each with its link and date, quoted as published (a
 * translation says so). No authority publishes awake times by age, so the card never shows an age table: only this family's
 * own sleeps, from 3 months (the age both sources below name). Every quote was read on its page on CHECKED (F21b keeps them
 * current).
 */
import type { Source } from './tummy-sources';

export const CHECKED = '4.12.2026';

export const MOH_SLEEP: Source = {
  who: 'משרד הבריאות',
  what: 'הרגלי שינה והיגיינת שינה',
  date: '30.6.2026',
  url: 'https://me.health.gov.il/parenting/raising-children/early-childhood-care/sleep/sleeping-habits/',
};

export const CPS_SLEEP: Source = {
  who: 'איגוד רופאי הילדים בקנדה',
  what: 'שינה בריאה לתינוק ולילד',
  date: '11.2024',
  url: 'https://caringforkids.cps.ca/handouts/healthy-living/healthy_sleep_for_your_baby_and_child',
  translated: true,
};

export const AWAKE_SOURCES: Source[] = [MOH_SLEEP, CPS_SLEEP];
