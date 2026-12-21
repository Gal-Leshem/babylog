/**
 * (F33, owner 21 Dec 2026) Insights in the owner's iPhone widget. A parent marks up to 2 questions "בווידג׳ט" in "בחירת שאלות"
 * (shared by both parents: `Settings.widgetQs`); a phone with the app open writes their short answers to the sheet's "Widget"
 * tab (`widget` action), and the widget, which reads the sheet through Google Sheets, shows them in its large size. The tab
 * holds only a line worked out from entries already in the sheet; nobody new reads it.
 */
import { USAGE_QUESTIONS } from './usage';

/** at most this many insights in the widget */
export const WIDGET_MAX = 2;
/** the longest question head or answer the server takes */
export const WIDGET_TEXT_MAX = 60;
/** a line's "valid until" is at most this far ahead of the server's clock */
export const WIDGET_UNTIL_MAX_MS = 24 * 60 * 60_000;
export const WIDGET_CATS = ['feed', 'sleep', 'diaper', 'general'] as const;
export type WidgetCat = (typeof WIDGET_CATS)[number];

/** One insight as the phone sends it: the question's id and topic, a short head and the bold answer. */
export interface WidgetLine {
  id: string;
  cat: WidgetCat;
  q: string;
  v: string;
  /** epoch ms after which the line is no longer true (the next feed's time passed, the day ended); missing = until replaced */
  until?: number;
}

/** A question id the server knows (the same list as the usage measurement, which every question must be in). */
export const isQuestionId = (x: unknown): x is string => typeof x === 'string' && Object.prototype.hasOwnProperty.call(USAGE_QUESTIONS, x);

/** The marked ids as stored: known ids only, no repeats, at most `WIDGET_MAX`, in order. */
export function widgetIds(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) if (isQuestionId(x) && !out.includes(x) && out.length < WIDGET_MAX) out.push(x);
  return out;
}
