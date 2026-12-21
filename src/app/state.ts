import { usageAllowed } from './consent';
import { consentOn } from './flags';
import { useSyncExternalStore } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';
import { DEFAULT_PREFS, type NightMode, type NightTint, type Prefs, type SummaryView, type HistoryView, type Layer } from './config';
import { Engine } from './engine';
import { browserStorage } from './storage';
import { setPumpIcon, setTummyIcon } from './labels';
import { Usage, type UsageKV } from './usage';
import type { QuestionStateName, UsageName } from '../shared/usage';
import { insights } from '../shared/insights';
import { moreAnswers } from '../shared/questions-data';
import { allQuestions, questionState } from './questions';
import { feedingOf } from '../shared/bottle';
import type { Medicine } from '../shared/medicines';
import { addDays } from '../shared/tz';

export const engine = new Engine({ storage: browserStorage, onRequest: countRequest });
/** (owner) every request to the server and the entries it carries, for the shared daily quota (adds to counts in memory only) */
function countRequest(writes: number): void {
  usage.count('sync.requests');
  for (let i = 0; i < writes; i++) usage.count('sync.ops');
}

// (owner, F15) usage counts of this phone: `count` only adds one in memory (see usage.ts)
const usageStore: UsageKV = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => localStorage.setItem(k, v),
};
export const usage = new Usage(usageStore);
export const count = (name: UsageName): void => usage.count(name);
/** (owner) Each insight question's state for this parent now: shown by itself, on / off by hand, or waiting for data. */
function questionStates(): Record<string, QuestionStateName> {
  const { events, settings } = engine.getState();
  const now = Date.now();
  const feeding = feedingOf(settings);
  const a = { ins: insights(events, now, settings.mergeWindowMin), more: moreAnswers(events, now, settings.mergeWindowMin, { nursing: feeding.breast, birth: settings.babyBirth }) };
  const out: Record<string, QuestionStateName> = {};
  for (const q of allQuestions(feeding)) {
    const c = prefs.questions[q.id];
    // by hand only, or not for this family's kinds of feeding (F18), and not turned on: neither shown nor waiting
    if (!c && (q.manualOnly || q.fits === false)) continue;
    out[q.id] = c ?? (questionState(q, a, undefined).shown ? 'shown' : 'waiting');
  }
  return out;
}
/** The app is being left: keep the counts (and the questions' state) and send whole past days in the background. */
export const leaveUsage = (): void => {
  const cfg = engine.getConfig();
  // (consent, owner 17-20 Dec) counts go out only with an agreement whose usage box is on (never a babysitter's): otherwise
  // what was counted is dropped, so switching them on later never sends days counted while they were off
  if (consentOn() && !usageAllowed(cfg)) {
    usage.forget();
    return usage.leave(() => false, undefined, '');
  }
  usage.leave((req) => engine.sendAway(req), cfg?.me, typeof __APP_COMMIT__ === 'string' ? __APP_COMMIT__ : '', questionStates);
};

export const useEngine = () => useSyncExternalStore(engine.subscribe, engine.getState);

/** Re-renders on a timer; returns the current time. */
export function useNow(intervalMs = 15_000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

// ---------- preferences (per device) ----------

const PREFS_KEY = 'bl.prefs.v1';
const savedPrefs = browserStorage.get<Partial<Prefs>>(PREFS_KEY) ?? {};
let prefs: Prefs = { ...DEFAULT_PREFS, ...savedPrefs, questions: savedPrefs.questions && typeof savedPrefs.questions === 'object' ? savedPrefs.questions : {} };
const prefListeners = new Set<() => void>();

function setPrefs(patch: Partial<Prefs>): void {
  prefs = { ...prefs, ...patch };
  browserStorage.set(PREFS_KEY, prefs);
  for (const l of prefListeners) l();
}
export const setNightMode = (mode: NightMode): void => setPrefs({ nightMode: mode });
export const setNightTint = (tint: NightTint): void => setPrefs({ nightTint: tint });
export const setSummaryView = (view: SummaryView): void => setPrefs({ summaryView: view });
export const setHistoryView = (view: HistoryView): void => setPrefs({ historyView: view });
export const setTimelineLayers = (layers: Layer[]): void => setPrefs({ timelineLayers: layers });
/** (owner, F16) 'on' / 'off' by hand, or undefined: back to automatic (shown once there is enough data). */
export const setQuestion = (id: string, v: 'on' | 'off' | undefined): void => {
  const questions = { ...prefs.questions };
  if (v) questions[id] = v;
  else delete questions[id];
  setPrefs({ questions });
};
export const setBottleKind = (k: 'expressed' | 'formula'): void => setPrefs({ bottleKind: k });
/** (F18) "לא עכשיו" to updating the default: not asked again on this phone for that kind and amount */
export const declineDefault = (k: 'expressed' | 'formula', ml: number): void => setPrefs({ declined: { ...prefs.declined, [k]: ml } });
/** (owner, F21) this phone's icon for tummy time */
export const setTummyIconPref = (icon: string): void => {
  setPrefs({ tummyIcon: icon });
  setTummyIcon(icon);
};
setTummyIcon(prefs.tummyIcon);
/** (owner, F30) this phone's drawing for pumping */
export const setPumpIconPref = (icon: string): void => {
  setPrefs({ pumpIcon: icon });
  setPumpIcon(icon);
};
setPumpIcon(prefs.pumpIcon);
/** (owner, F26) this phone's switch for the light motion: `data-motion="off"` on <html> turns every rule of motion.css off */
const applyMotion = (v: Prefs['motion']): void => {
  if (typeof document === 'undefined') return;
  if (v === 'off') document.documentElement.dataset.motion = 'off';
  else delete document.documentElement.dataset.motion;
};
export const setMotion = (v: 'on' | 'off'): void => {
  setPrefs({ motion: v });
  applyMotion(v);
};
applyMotion(prefs.motion);
export const getPrefs = (): Prefs => prefs;
export const usePrefs = (): Prefs =>
  useSyncExternalStore(
    (fn) => {
      prefListeners.add(fn);
      return () => prefListeners.delete(fn);
    },
    () => prefs,
  );

// ---------- toast with undo ----------

/** (owner, F18) "the last five bottles were 120 ml: make it the default?" */
export interface Suggest {
  text: string;
  yes: () => void;
  no: () => void;
}

export interface Toast {
  id: number;
  text: string;
  undo?: () => void;
  /** a second button, e.g. "התעורר" after logging a feed while the baby is marked asleep */
  action?: { label: string; run: () => void; /** shown with the button on a row of its own, set apart from the message */ note?: string };
  tone?: 'ok' | 'warn' | 'error';
  /**
   * "It happened earlier": small buttons (minutes before the logged time) that move the entry just logged. `pick` moves it and
   * returns the toast's new text (null when it could not be moved); `chosen` is the button in effect.
   */
  earlier?: { pick: (mins: number) => string | null; chosen?: number };
  /**
   * (owner) A button in the toast was used: the toast stays for TOAST_DONE_MS with that button lit, so the parent sees the tap
   * worked, and then goes. 'undo': taken back (nothing else can be used any more); 'earlier': moved (another minute can still be
   * picked in that moment, counted from the logged time as before).
   */
  done?: 'undo' | 'earlier' | 'amount';
  /**
   * (owner, F18) After a bottle: − / + buttons for the amount just logged (`step` changes it and returns the toast's new text,
   * null when it could not). Such a toast stays while it is used (`sticky`): a tap gives it a fresh short time, not the
   * moment of TOAST_DONE_MS, so the amount and "היה לפני" can both be set.
   */
  amount?: { ml: number | null; step: (deltaMl: number) => { text: string; ml: number | null; suggest: Suggest | null } | null; suggest?: Suggest | null };
  sticky?: boolean;
  /** (owner, feedback #6) one more step offered in a row of its own, e.g. after a medicine's last dose: archive it */
  offer?: { text: string; label: string; act: () => void };
  /**
   * (owner, F1) the other parent logged exactly the same a few minutes before: a row of its own (`text`) with "מחיקת הרישום
   * שלי", which takes this entry back like "ביטול" and says whose entry stays (`kept`). "היה לפני" and the amount make room for it.
   */
  double?: { text: string; kept: string };
}

/** How long the toast stays after one of its buttons was used (owner: a moment of feedback, then gone). */
export const TOAST_DONE_MS = 1_000;
/**
 * (owner bug) A tap aimed at the toast just as it went landed on what lay under it (an entry in the recent list opened its edit
 * window; near the bottom, a tab). So a toast that goes by itself is first only made invisible: its place keeps catching taps
 * for this long, and only then is it removed.
 */
export const TOAST_SHIELD_MS = 600;
/** After a finger leaves a toast it was resting on, the toast stays at least this long. */
const TOAST_AFTER_TOUCH_MS = 1_500;

let toast: Toast | null = null;
/** The toast on screen has gone by itself: invisible, still catching taps (TOAST_SHIELD_MS). */
let toastGone = false;
let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const toastListeners = new Set<() => void>();
const emitToast = () => toastListeners.forEach((l) => l());

/** The toast's time is up: invisible at once, removed after the shield time. */
function fadeToast(): void {
  clearTimeout(toastTimer);
  if (!toast) return;
  toastGone = true;
  toast = { ...toast };
  emitToast();
  toastTimer = setTimeout(hideToast, TOAST_SHIELD_MS);
}

export function showToast(t: Omit<Toast, 'id'>, ms = 5000): void {
  toast = { ...t, id: ++toastSeq };
  toastGone = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(fadeToast, ms);
  emitToast();
}
/** Changes the toast on screen (if it is still the same one and still shown) and gives it a fresh `ms` before it goes. */
export function updateToast(id: number, patch: Partial<Omit<Toast, 'id'>>, ms = 5000): void {
  if (!toast || toast.id !== id || toastGone) return;
  toast = { ...toast, ...patch };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(fadeToast, ms);
  emitToast();
}
/** A finger is on the toast: it does not go from under it. */
export function holdToast(id: number): void {
  if (!toast || toast.id !== id || toastGone) return;
  clearTimeout(toastTimer);
}
/** The finger left the toast (a button's own action, which comes right after, may set its own time). */
export function releaseToast(id: number): void {
  if (!toast || toast.id !== id || toastGone) return;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(fadeToast, TOAST_AFTER_TOUCH_MS);
}
/** Removes the toast at once (e.g. a form is opening: its buttons must be reachable right away). */
export function hideToast(): void {
  clearTimeout(toastTimer);
  toast = null;
  toastGone = false;
  emitToast();
}
export const isToastGone = (): boolean => toastGone;
/** The toast on screen, gone or not (null: none). */
export const currentToast = (): Toast | null => toast;
export const useToast = (): Toast | null =>
  useSyncExternalStore(
    (fn) => {
      toastListeners.add(fn);
      return () => toastListeners.delete(fn);
    },
    () => toast,
  );

/**
 * (owner, 28 Nov 2026) A course of doses that began before the days the phone holds: its older doses (from its start up to the
 * day before `defaultRange().from`) are counted by the server (`doseCount`), asked once per course and day, and attached to the
 * medicine as `courseOlder` with the last day counted (`courseOlderThrough`), so the phone counts only its own days after it
 * (it may hold that day too: no dose counted twice). Never saved. A refusal (an older server) or a failure is remembered for
 * ten minutes, so a screen never asks again and again; until a count comes the course counts what the phone holds.
 */
const RETRY_DOSE_COUNT_MS = 10 * 60_000;
const olderDoses = new Map<string, number | 'asking' | { failedAt: number }>();
const olderListeners = new Set<() => void>();
export function withOlderDoses(meds: readonly Medicine[]): Medicine[] {
  const from = engine.defaultRange().from;
  const through = addDays(from, -1);
  return meds.map((m) => {
    if (m.course !== 'doses' || !m.courseStart || m.courseStart >= from) return m;
    const key = `${m.id}|${m.courseStart}|${from}`;
    const known = olderDoses.get(key);
    if (typeof known === 'number') return { ...m, courseOlder: known, courseOlderThrough: through };
    const failed = typeof known === 'object' && Date.now() - known.failedAt < RETRY_DOSE_COUNT_MS;
    if (known === undefined || (typeof known === 'object' && !failed)) {
      olderDoses.set(key, 'asking');
      const fail = () => void olderDoses.set(key, { failedAt: Date.now() });
      engine.ask({ action: 'doseCount', medicine: m.id, from: m.courseStart, to: through }).then((r) => {
        if (!r.ok || typeof r.count !== 'number') return fail();
        olderDoses.set(key, r.count);
        for (const f of olderListeners) f(); // only a count re-renders
      }, fail);
    }
    return m;
  });
}
/** Re-renders when a count of older doses arrives. */
export function useOlderDoses(): void {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    olderListeners.add(f);
    return () => void olderListeners.delete(f);
  }, []);
}
