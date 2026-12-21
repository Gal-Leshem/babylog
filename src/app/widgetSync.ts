import type { ApiRequest, ApiResponse } from '../shared/protocol';
import type { BabyEvent, Settings } from '../shared/types';
import type { WidgetLine } from '../shared/widget';
import { widgetIds } from '../shared/widget';
import { insights } from '../shared/insights';
import { moreAnswers } from '../shared/questions-data';
import { feedingOf } from '../shared/bottle';
import { allQuestions } from './questions';
import { widgetLines, widgetSig } from './widgetLines';
import { type KV, browserStorage } from './storage';

/**
 * (F33, owner 21 Dec 2026) Keeps the sheet's "Widget" tab current from a parent's phone of the owner's own server (the one
 * whose sheet the iPhone widget reads; a family's server and a caregiver's phone get no sheet link and never write): a short
 * while after the entries or the marks change, while the app is in view, the marked insights' lines are worked out here and
 * written when their words changed. Lines that run out (`until`) are written again every hour while the app is open.
 */
export const WIDGET_KEY = 'bl.widget.v1';
export const WIDGET_REFRESH_MS = 60 * 60_000;
export const WIDGET_SETTLE_MS = 4_000;

export interface WidgetSent {
  /** the server it went to (another family on this phone is another tab) */
  url: string;
  sig: string;
  t: number;
  until: boolean;
}

/** Whether this phone should write the lines now: never sent to this server, other words, or lines that run out and an hour passed. */
export function widgetDue(lines: readonly WidgetLine[], sent: WidgetSent | null, url: string, now: number): boolean {
  // (review) a phone that never wrote and has nothing to say sends nothing (no request, no empty tab)
  if (!sent || sent.url !== url) return lines.length > 0;
  if (sent.sig !== widgetSig(lines)) return true;
  return lines.some((l) => l.until !== undefined) && now - sent.t >= WIDGET_REFRESH_MS;
}

/** The lines for these entries and settings now. */
export function linesNow(events: readonly BabyEvent[], settings: Settings, now: number): WidgetLine[] {
  const ids = widgetIds(settings.widgetQs);
  if (!ids.length) return [];
  const feeding = feedingOf(settings);
  const a = { ins: insights(events, now, settings.mergeWindowMin), more: moreAnswers(events, now, settings.mergeWindowMin, { nursing: feeding.breast, birth: settings.babyBirth }) };
  return widgetLines(ids, allQuestions(feeding), a, now);
}

export interface WidgetSyncDeps {
  /** the server's address when this phone may write (a parent's phone with the sheet link), else null */
  url: () => string | null;
  state: () => { events: readonly BabyEvent[]; settings: Settings };
  ask: (req: ApiRequest) => Promise<ApiResponse>;
  now?: () => number;
  store?: KV;
}

/** One check: works the lines out and writes them when due. Resolves to whether a write was taken by the server. */
export async function widgetTick(d: WidgetSyncDeps, busy: { on: boolean; until?: number }): Promise<boolean> {
  const url = d.url();
  const now = (d.now ?? Date.now)();
  if (!url || busy.on || (busy.until ?? 0) > now) return false;
  const store = d.store ?? browserStorage;
  const { events, settings } = d.state();
  const lines = linesNow(events, settings, now);
  const sent = store.get<WidgetSent>(WIDGET_KEY);
  if (!widgetDue(lines, sent && typeof sent === 'object' ? sent : null, url, now)) return false;
  busy.on = true;
  try {
    const r = await d.ask({ action: 'widget', items: lines });
    // (review) refused (a server a version behind answers unknown_action): not again for an hour, not at every check
    if (!r.ok) {
      busy.until = now + WIDGET_REFRESH_MS;
      return false;
    }
    store.set(WIDGET_KEY, { url, sig: widgetSig(lines), t: now, until: lines.some((l) => l.until !== undefined) } satisfies WidgetSent);
    return true;
  } catch {
    return false; // no network: the next change or the hourly check tries again
  } finally {
    busy.on = false;
  }
}

/** Starts the checks: after the app's data changes (settled), every 10 minutes and on return, only while the app is in view. */
export function startWidgetSync(d: WidgetSyncDeps & { subscribe: (fn: () => void) => () => void }): () => void {
  const busy: { on: boolean; until?: number } = { on: false };
  let timer: ReturnType<typeof setTimeout> | null = null;
  const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
  const soon = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (visible()) void widgetTick(d, busy);
    }, WIDGET_SETTLE_MS);
  };
  let last = d.state();
  const unsub = d.subscribe(() => {
    const s = d.state();
    if (s.events === last.events && s.settings === last.settings) return;
    last = s;
    soon();
  });
  const every = setInterval(soon, 10 * 60_000);
  const onShow = () => visible() && soon();
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onShow);
  soon();
  return () => {
    unsub();
    clearInterval(every);
    if (timer) clearTimeout(timer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onShow);
  };
}
