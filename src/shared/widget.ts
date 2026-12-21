/**
 * (F33, owner 21 Dec 2026) Insights in the parents' iPhone widgets. Each parent marks up to 2 questions "בווידג׳ט" in "בחירת
 * שאלות" for their own widget (owner, 21 Dec: per parent; `Settings.widgetQs1` / `widgetQs2`, by the parent's place in
 * `Settings.parents`); that parent's phone, with the app open, writes their short answers to that parent's two rows of the
 * sheet's "Widget" tab (`widget` action), and each parent's widget, which reads the sheet through Google Sheets, shows its own
 * rows in its large size. The tab holds only lines worked out from entries already in the sheet.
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

/** The Settings key of each parent's marks: the first parent's, the second's (by place in `Settings.parents`). */
export const WIDGET_KEYS = ['widgetQs1', 'widgetQs2'] as const;
export type WidgetKey = (typeof WIDGET_KEYS)[number];

/** This parent's place (0 or 1) among the parents now, or -1 (a caregiver, or a name that is not a parent's). */
export const parentIndex = (parents: readonly string[], me: string | undefined): number => (me ? parents.indexOf(me) : -1);

/** A question id the server knows (the same list as the usage measurement, which every question must be in). */
export const isQuestionId = (x: unknown): x is string => typeof x === 'string' && Object.prototype.hasOwnProperty.call(USAGE_QUESTIONS, x);

/** The marked ids as stored: known ids only, no repeats, at most `WIDGET_MAX`, in order. */
export function widgetIds(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) if (isQuestionId(x) && !out.includes(x) && out.length < WIDGET_MAX) out.push(x);
  return out;
}
