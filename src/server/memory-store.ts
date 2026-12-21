import type { ConsentRecord, FeedbackItem, UsageTotal, VisitQuestion } from '../shared/protocol';
import { DEFAULT_SETTINGS, type BabyEvent, type Settings } from '../shared/types';
import type { Store, UsageStored } from './core';
import { type People, NO_PEOPLE } from './people';
import type { UsageDay } from '../shared/usage';
import type { WidgetLine } from '../shared/widget';

/** One stored usage row (tests and the mock server read them). */
export interface UsageRow extends UsageDay {
  user: string;
  install: string;
  version: string;
  updated: string;
}
import { type Change, type Journal, type Since, record, since } from './journal';

const copySettings = (s: Settings): Settings => ({
  ...s,
  parents: [...s.parents] as [string, string],
  medicines: (s.medicines ?? []).map((x) => ({ ...x })),
  ...(s.carers ? { carers: [...s.carers] } : {}),
  ...(s.renamed ? { renamed: { ...s.renamed } } : {}),
  ...(s.widgetQs1 ? { widgetQs1: [...s.widgetQs1] } : {}),
  ...(s.widgetQs2 ? { widgetQs2: [...s.widgetQs2] } : {}),
});

/** In-memory Store used by tests, the mock server and the app's optimistic layer. */
export class MemoryStore implements Store {
  private rows: BabyEvent[];
  private settings: Settings;
  private rev: number;
  private journal: Journal | null = null;
  private feedback: FeedbackItem[] = [];
  private feedbackSeq = 0;
  private visit: VisitQuestion[] = [];
  /** (consent) the agreements, oldest first */
  readonly consents: ConsentRecord[] = [];
  private usage: UsageRow[] = [];
  private peopleState: People = NO_PEOPLE;

  constructor(rows: readonly BabyEvent[] = [], settings: Settings = DEFAULT_SETTINGS, rev = 0) {
    this.rev = rev;
    this.rows = rows.map((r) => ({ ...r }));
    this.settings = copySettings(settings);
  }

  recent(n: number): BabyEvent[] {
    return this.rows.slice(-n).map((r) => ({ ...r }));
  }
  all(): BabyEvent[] {
    return this.rows.map((r) => ({ ...r }));
  }
  count(): number {
    return this.rows.length;
  }
  find(id: string): BabyEvent | undefined {
    const r = this.rows.find((x) => x.id === id);
    return r ? { ...r } : undefined;
  }
  append(e: BabyEvent): void {
    this.rows.push({ ...e });
  }
  replace(e: BabyEvent): boolean {
    const i = this.rows.findIndex((x) => x.id === e.id);
    if (i < 0) return false;
    this.rows[i] = { ...e };
    return true;
  }
  /** (F29) the caregivers' keys and codes (hashes only) */
  people(): People {
    return JSON.parse(JSON.stringify(this.peopleState)) as People;
  }
  setPeople(p: People): void {
    this.peopleState = JSON.parse(JSON.stringify(p)) as People;
  }
  getSettings(): Settings {
    return copySettings(this.settings);
  }
  setSettings(s: Settings): void {
    this.settings = copySettings(s);
  }
  sheetUrl(): string {
    return '';
  }
  revision(): string {
    return String(this.rev);
  }
  bump(change?: Change): void {
    const prev = String(this.rev);
    this.rev += 1;
    this.journal = record(this.journal, prev, String(this.rev), change);
  }
  changesSince(rev: string): Since | null {
    return since(this.journal, rev, String(this.rev));
  }
  usageSave(user: string, install: string, version: string, days: readonly UsageDay[], now: string): void {
    for (const d of days) {
      const row: UsageRow = { date: d.date, counts: { ...d.counts }, ...(d.states ? { states: { ...d.states } } : {}), user, install, version, updated: now };
      const i = this.usage.findIndex((r) => r.date === d.date && r.user === user && r.install === install);
      if (i >= 0) this.usage[i] = row;
      else this.usage.push(row);
    }
  }
  usageTotals(dates: readonly string[]): UsageTotal[] {
    return dates.map((date) => {
      const rows = this.usage.filter((r) => r.date === date);
      const sum = (k: string) => rows.reduce((a, r) => a + (r.counts[k] ?? 0), 0);
      return { date, requests: sum('sync.requests'), ops: sum('sync.ops'), phones: new Set(rows.map((r) => r.install)).size };
    });
  }
  usageRows(dates: readonly string[]): UsageStored[] {
    return this.usage
      .filter((r) => dates.includes(r.date))
      .map((r) => ({ date: r.date, user: r.user, install: r.install, version: r.version, counts: { ...r.counts }, ...(r.states ? { states: { ...r.states } } : {}) }));
  }
  usageAll(): UsageRow[] {
    return this.usage.map((r) => ({ ...r, counts: { ...r.counts } }));
  }
  feedbackAll(): FeedbackItem[] {
    return this.feedback.map((f) => ({ ...f }));
  }
  feedbackAdd(item: Omit<FeedbackItem, 'no'>): FeedbackItem {
    const stored = { ...item, no: ++this.feedbackSeq };
    this.feedback.push(stored);
    return { ...stored };
  }
  feedbackClear(ids?: readonly string[]): void {
    this.feedback = ids ? this.feedback.filter((f) => !ids.includes(f.id)) : [];
  }
  consentIds(): string[] {
    return this.consents.map((c) => c.id);
  }
  consentAdd(c: ConsentRecord): void {
    this.consents.push({ ...c });
  }
  /** (F33) the "Widget" tab as last written (tests and the mock server read it) */
  /** (F33) each parent's lines (index 0 and 1), as the Widget tab's rows */
  widget: ({ lines: WidgetLine[]; at: string } | null)[] = [null, null];
  widgetSave(parent: number, lines: readonly WidgetLine[], at: string): void {
    this.widget[parent] = { lines: lines.map((l) => ({ ...l })), at };
  }
  visitAll(): VisitQuestion[] {
    return this.visit.map((q) => ({ ...q }));
  }
  visitAdd(q: VisitQuestion): void {
    this.visit.push({ ...q });
  }
  visitEdit(id: string, text: string, edited: string): boolean {
    const q = this.visit.find((x) => x.id === id);
    if (q) Object.assign(q, { text, edited });
    return !!q;
  }
  visitDelete(ids: readonly string[]): void {
    this.visit = this.visit.filter((q) => !ids.includes(q.id));
  }
}
