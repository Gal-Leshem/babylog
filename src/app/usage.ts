import type { ApiRequest } from '../shared/protocol';
import { localDate } from '../shared/tz';
import { type QuestionStateName, USAGE_LABELS, USAGE_MAX_DAYS, USAGE_QUESTIONS, type UsageName } from '../shared/usage';

/**
 * (owner, F15) Usage counts of this phone, per day (numbers only). Costs nothing while the app is used: `count` adds one in
 * memory; the counts are written to the phone's storage only when the app is left, and whole past days are sent then, once,
 * in one background request (a beacon: nobody waits for it, it is not in the sync queue and takes no lock on the server).
 * A day whose beacon was not taken is sent the next time; one that was taken and lost is simply missing (analytics only).
 */
export interface UsageKV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export const USAGE_KEY = 'bl.usage.v1';

interface Saved {
  install: string;
  days: Record<string, Record<string, number>>;
  /** (owner) the state of each insight question, as last seen on that day */
  states?: Record<string, Record<string, QuestionStateName>>;
}

export class Usage {
  private saved: Saved | null = null;
  private dirty = false;

  constructor(
    private readonly storage: UsageKV,
    private readonly now: () => number = Date.now,
    private readonly newId: () => string = () => Math.random().toString(36).slice(2, 10),
  ) {}

  private data(): Saved {
    if (this.saved) return this.saved;
    let s: Partial<Saved> | null = null;
    try {
      s = JSON.parse(this.storage.getItem(USAGE_KEY) ?? 'null') as Partial<Saved> | null;
    } catch {
      s = null;
    }
    this.saved = {
      install: typeof s?.install === 'string' && s.install ? s.install : this.newId(),
      days: s?.days && typeof s.days === 'object' ? s.days : {},
      // (bug caught by a test) the questions' states are read back too, or a reopened app sent the day without them
      ...(s?.states && typeof s.states === 'object' ? { states: s.states } : {}),
    };
    if (!s?.install) this.dirty = true;
    return this.saved;
  }

  /** (consent) This phone's random id, as the usage rows carry it. */
  installId(): string {
    return this.data().install;
  }

  /** (consent) Usage counts are off on this phone: what was counted is dropped, never sent later. */
  forget(): void {
    const s = this.data();
    if (!Object.keys(s.days).length && !s.states) return;
    s.days = {};
    delete s.states;
    this.dirty = true;
  }

  count(name: UsageName): void {
    const days = this.data().days;
    const d = (days[localDate(this.now())] ??= {});
    d[name] = (d[name] ?? 0) + 1;
    this.dirty = true;
  }

  /**
   * The app is being left: keep the counts (and, when given, today's state of each insight question), and hand whole past days
   * to `send` (once; kept for next time if it was refused).
   */
  leave(send: (req: ApiRequest) => boolean, user: string | undefined, version: string, states?: () => Record<string, QuestionStateName>): void {
    const s = this.data();
    const today = localDate(this.now());
    if (states) {
      try {
        const now = states();
        const all = (s.states ??= {});
        if (JSON.stringify(all[today] ?? null) !== JSON.stringify(now)) {
          all[today] = now;
          this.dirty = true;
        }
      } catch {
        /* a snapshot that fails must not stop the counts */
      }
    }
    const dates = Object.keys(s.days).sort();
    for (const d of dates.slice(0, Math.max(0, dates.length - USAGE_MAX_DAYS))) delete s.days[d]; // never grows without end
    for (const d of Object.keys(s.states ?? {})) if (!(d in s.days)) delete s.states![d]; // goes with its day
    const past = Object.keys(s.days).filter((d) => d < today).sort();
    if (user && past.length) {
      // a counter this version no longer knows (renamed) would make the server refuse the whole day: leave it out
      const known = (c: Record<string, number>) => Object.fromEntries(Object.entries(c).filter(([k]) => k in USAGE_LABELS));
      const knownStates = (st: Record<string, QuestionStateName>) => Object.fromEntries(Object.entries(st).filter(([k]) => k in USAGE_QUESTIONS));
      const ok = send({ action: 'usage', user, install: s.install, version, days: past.map((date) => ({ date, counts: known(s.days[date]!), ...(s.states?.[date] ? { states: knownStates(s.states[date]) } : {}) })) });
      if (ok) {
        for (const d of past) {
          delete s.days[d];
          delete s.states?.[d];
        }
        this.dirty = true;
      }
    }
    if (!this.dirty) return;
    try {
      this.storage.setItem(USAGE_KEY, JSON.stringify(s));
      this.dirty = false;
    } catch {
      /* storage full or blocked: the counts stay in memory */
    }
  }

  /** Counts kept on this phone (tests). */
  peek(): Record<string, Record<string, number>> {
    return this.data().days;
  }
}
