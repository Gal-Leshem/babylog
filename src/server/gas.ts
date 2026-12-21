/// <reference types="google-apps-script" />
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML, DEFAULT_FEEDING, type Feeding } from '../shared/bottle';
import { TUMMY_GOAL_MAX, type TummySettings } from '../shared/activity';
import { type Medicine, normalizeMedicine } from '../shared/medicines';
import { API_VERSION, type ConsentRecord, type FeedbackItem, type FeedbackKind, type UsageTotal, type VisitQuestion } from '../shared/protocol';
import { QUESTION_STATES, USAGE_LABELS, USAGE_QUESTIONS, type UsageDay, questionColumn } from '../shared/usage';
import { TZ_NAME, formatLocal, parseLocal } from '../shared/tz';
import { type BabyEvent, DEFAULT_SETTINGS, type EventType, type Settings, type Source } from '../shared/types';
import { encodeAdminCode, encodeInstallCode, makeCheckKey } from './auth';
import { type Deps, type Store, type UsageStored, handle } from './core';
import { type Change, type Since, parseJournal, record, since } from './journal';
import { README_ROWS } from './readme';
import { makeTimer } from './timing';
import { type People, parsePeople } from './people';
import { WIDGET_KEYS, WIDGET_MAX, type WidgetKey, type WidgetLine, widgetIds } from '../shared/widget';

/** Replaced at build time. Non-empty only in the TEST build. */
declare const __FIXED_KEY__: string;
/**
 * The deployed web app address (ends in /exec), embedded by the deploy pipeline. Needed because
 * ScriptApp.getService().getUrl() returns the editor's private /dev address when run from the editor.
 */
declare const __EXEC_URL__: string;
/** The commit this bundle was built from (replaced at build time). */
declare const __BUILD__: string;
/** 'family' for a family's server (see families.ts), 'owner' for the owner's and the test server (replaced at build time). */
declare const __ROLE__: string;
const FAMILY = __ROLE__ === 'family';

const EVENTS = 'Events';
const SETTINGS = 'Settings';
const README = 'קרא אותי';
const MEDICINES = 'Medicines';
/** One row per medicine besides vitamin D; numbers that do not apply to the schedule are left empty. */
const MED_HEADER = ['id', 'name', 'dose', 'schedule', 'times_per_day', 'every_hours', 'min_gap_hours', 'max_per_day', 'course', 'course_count', 'status', 'created', 'icon', 'dose_unit', 'course_until', 'course_start'];
// new columns are only ever appended (rows from older versions still read); 'prev' = the event before its last edit
const HEADER = ['id', 'type', 'detail', 'start', 'end', 'user', 'source', 'note', 'created', 'edited', 'deleted', 'prev'];
const COLS = HEADER.length;
const DATE_FORMAT = 'yyyy-mm-dd hh:mm';
/** (owner) Feedback: its own tab, readable in the sheet (the kind in Hebrew). The number comes from `FEEDBACK_SEQ`. */
const FEEDBACK = 'משוב';
const FB_HEADER = ['מספר', 'נוצר', 'מי', 'סוג', 'טקסט', 'גרסה', 'יומן סנכרון', 'id'];
const FB_KIND: Record<FeedbackKind, string> = { bug: 'באג', idea: 'רעיון', other: 'אחר' };
/** (owner, F17) The parents' questions for the next visit: their own tab, read only when the "לביקור" screen asks. */
const VISIT = 'שאלות לביקור';
// (owner, 7 Dec) 'נערך' added at the end: a tab made before it gets the title with its first edit
const VISIT_HEADER = ['נוצר', 'מי', 'שאלה', 'id', 'נערך'];
/** (consent, owner 17 Dec) who agreed to "פרטיות ותנאים", when, on which phone, which version; the usage counts box */
const CONSENT = 'הסכמות';
const CONSENT_HEADER = ['נוצר', 'מי', 'תפקיד', 'מכשיר', 'גרסה', 'ספירות שימוש', 'id'];
/**
 * (F33) the insights the parents' iPhone widgets show (they read this tab through Google Sheets): the first parent's 2 rows,
 * then the second's (column `parent` = 1 or 2); a phone replaces only its parent's rows
 */
const WIDGET = 'Widget';
const WIDGET_HEADER = ['parent', 'id', 'cat', 'q', 'v', 'until', 'at'];
/** A cell that starts with = + - or @ would be taken as a formula: an apostrophe in front keeps it text (Sheets hides it). */
// (owner, F15) usage counts: one row per day, parent and phone; a column per counter (new counters get a column at the end)
const USAGE = 'שימוש';
const USAGE_FIXED = ['תאריך', 'הורה', 'מכשיר', 'גרסה', 'עודכן'];
const asText = (t: string): string => (/^[=+\-@]/.test(t) ? `'${t}` : t);
const fromText = (v: unknown): string => String(v ?? '').replace(/^'(?=[=+\-@])/, '');

function toLocal(v: unknown): string {
  if (v instanceof Date) return formatLocal(v.getTime());
  return v === null || v === undefined ? '' : String(v);
}
function toCell(s: string): Date | string {
  if (!s) return '';
  const t = parseLocal(s);
  return Number.isNaN(t) ? s : new Date(t);
}
function rowToEvent(r: unknown[]): BabyEvent {
  return {
    id: String(r[0] ?? ''),
    type: String(r[1] ?? '') as EventType,
    detail: String(r[2] ?? ''),
    start: toLocal(r[3]),
    end: toLocal(r[4]),
    user: String(r[5] ?? ''),
    source: String(r[6] ?? 'app') as Source,
    note: String(r[7] ?? ''),
    created: toLocal(r[8]),
    edited: toLocal(r[9]),
    deleted: r[10] === true || String(r[10]).toUpperCase() === 'TRUE',
    prev: String(r[11] ?? ''),
  };
}
function eventToRow(e: BabyEvent): unknown[] {
  return [e.id, e.type, e.detail, toCell(e.start), toCell(e.end), e.user, e.source, e.note, toCell(e.created), toCell(e.edited), e.deleted, e.prev ?? ''];
}

/** Where this request spent its time (`makeTimer`: a timed call inside another counts only for itself). */
const timer = makeTimer();
const timed = <T>(kind: string, fn: () => T): T => timer.timed(kind, fn);

/** (F18) The feeding settings from the Settings tab, or nothing when they were never set (or were broken by hand). */
function feedingFrom(map: Record<string, string>): { feeding?: Feeding } {
  const on = (v: string | undefined) => (v === 'true' || v === 'TRUE' ? true : v === 'false' || v === 'FALSE' ? false : null);
  const f = { breast: on(map.feedBreast), expressed: on(map.feedExpressed), formula: on(map.feedFormula) };
  if (f.breast === null || f.expressed === null || f.formula === null || !(f.breast || f.expressed || f.formula)) return {};
  const ml = (v: string | undefined, d: number) => {
    const n = Number(v);
    return v !== '' && Number.isInteger(n) && n >= BOTTLE_MIN_ML && n <= BOTTLE_MAX_ML ? n : d;
  };
  const measure = (v: string | undefined) => on(v) ?? undefined; // (F22) empty = never chosen
  const em = measure(map.measureExpressed);
  const fm = measure(map.measureFormula);
  const pump = measure(map.feedPump); // (F30) empty = never turned on
  return {
    feeding: {
      breast: f.breast,
      expressed: f.expressed,
      formula: f.formula,
      expressedMl: ml(map.mlExpressed, DEFAULT_FEEDING.expressedMl),
      formulaMl: ml(map.mlFormula, DEFAULT_FEEDING.formulaMl),
      ...(em === undefined ? {} : { expressedMeasure: em }),
      ...(fm === undefined ? {} : { formulaMeasure: fm }),
      ...(pump === undefined ? {} : { pump }),
    },
  };
}

/** (F21) Tummy time on or off and its goal, from the Settings tab; nothing when never set (off) or broken by hand. */
function tummyFrom(map: Record<string, string>): { tummy?: TummySettings } {
  const on = map.tummyOn === 'true' || map.tummyOn === 'TRUE' ? true : map.tummyOn === 'false' || map.tummyOn === 'FALSE' ? false : null;
  const goal = Number(map.tummyGoal);
  if (on === null) return {};
  return { tummy: { on, goal: map.tummyGoal !== '' && Number.isInteger(goal) && goal >= 0 && goal <= TUMMY_GOAL_MAX ? goal : 0 } };
}

class SheetStore implements Store {
  private ss = timed('open', () => SpreadsheetApp.getActive());

  /**
   * (owner's sync log 3: 0.5 to 2.8 s of a tap was not timed) The Events tab and its row count are looked up once per request:
   * each is a call to Google, and on the real sheet the first of them is where the spreadsheet actually loads ('sheet').
   */
  private eventsTab: GoogleAppsScript.Spreadsheet.Sheet | null = null;
  private lastRowSeen: number | null = null;
  private events(): GoogleAppsScript.Spreadsheet.Sheet {
    return (this.eventsTab ??= timed('sheet', () => this.ss.getSheetByName(EVENTS)) ?? fatal('Events sheet missing: run setup()'));
  }
  private lastRow(): number {
    return (this.lastRowSeen ??= timed('sheet', () => this.events().getLastRow()));
  }
  /** Taking the lock: another request may have appended rows while this one waited, so the row count is read again. */
  locked(): void {
    this.lastRowSeen = null;
  }
  private read(fromRow: number): BabyEvent[] {
    const sh = this.events();
    const last = this.lastRow();
    if (last < 2) return [];
    const start = Math.max(2, fromRow);
    const values = timed('read', () => sh.getRange(start, 1, last - start + 1, COLS).getValues());
    const out: BabyEvent[] = [];
    values.forEach((r, i) => {
      if (r[0] === '') return;
      const e = rowToEvent(r);
      this.rows.set(e.id, start + i); // a row read is a row found: an edit of it needs no search of the whole sheet
      out.push(e);
    });
    return out;
  }
  recent(n: number): BabyEvent[] {
    return this.read(this.lastRow() - n + 1);
  }
  all(): BabyEvent[] {
    return this.read(2);
  }
  count(): number {
    return Math.max(0, this.lastRow() - 1);
  }
  /** The 'prev' column has its title (checked once per request, only when an edit needs it). */
  private prevTitled = false;
  /** Rows found in this request (rows never move: events are only appended or rewritten in place). */
  private rows = new Map<string, number>();
  private rowOf(id: string): number {
    const seen = this.rows.get(id);
    if (seen) return seen;
    const hit = timed('find', () => this.events().getRange('A2:A').createTextFinder(id).matchEntireCell(true).matchCase(true).findNext());
    const row = hit ? hit.getRow() : 0;
    if (row) this.rows.set(id, row);
    return row;
  }
  find(id: string): BabyEvent | undefined {
    const row = this.rowOf(id);
    if (!row) return undefined;
    return rowToEvent(this.events().getRange(row, 1, 1, COLS).getValues()[0]!);
  }
  append(e: BabyEvent): void {
    const sh = this.events();
    const last = this.lastRow();
    timed('write', () => {
      sh.appendRow(eventToRow(e));
      SpreadsheetApp.flush();
    });
    this.lastRowSeen = last + 1; // appendRow writes right after the last row with content
    this.rows.set(e.id, last + 1);
  }
  replace(e: BabyEvent): boolean {
    const row = this.rowOf(e.id);
    if (!row) return false;
    timed('write', () => {
      // a sheet made before the 'prev' column existed gets its title the first time an edit needs it
      if (e.prev && !this.prevTitled) {
        const title = this.events().getRange(1, COLS);
        if (title.getValue() !== HEADER[COLS - 1]) title.setValue(HEADER[COLS - 1]!).setFontWeight('bold');
        this.prevTitled = true;
      }
      this.events().getRange(row, 1, 1, COLS).setValues([eventToRow(e)]);
      SpreadsheetApp.flush();
    });
    return true;
  }
  /**
   * Reading the Settings and Medicines tabs is the slowest thing a list does (measured: 0.5 to 2 s), and they change rarely.
   * So the settings are also kept as one script property, which arrives with the properties every request reads anyway.
   * The copy is valid only for the settings version it was read at (`SETTINGS_REV`, moved by every save), so a reader that
   * raced with a save can never leave an old copy behind. The sheet stays the store; a hand edit of those two tabs is picked
   * up by running setup() again.
   */
  getSettings(): Settings {
    const ver = P().SETTINGS_REV ?? '0';
    try {
      const c = JSON.parse(P().SETTINGS_JSON ?? 'null') as { v?: string; s?: Settings } | null;
      if (c && c.v === ver && c.s && Array.isArray(c.s.medicines) && Array.isArray(c.s.parents)) return c.s;
    } catch {
      /* unreadable copy: read the sheet */
    }
    const s = timed('settings', () => this.readSettings());
    const json = JSON.stringify({ v: ver, s });
    if (json.length <= SETTINGS_CACHE_MAX) {
      try {
        timed('props', () => props().setProperty('SETTINGS_JSON', json));
        P().SETTINGS_JSON = json;
      } catch {
        /* no copy this time: the sheet was read, the answer is right */
      }
    }
    return s;
  }
  /** Straight from the sheet (setup uses it, so a hand edit can be taken in). */
  readSettings(): Settings {
    const sh = this.ss.getSheetByName(SETTINGS);
    const map: Record<string, string> = {};
    if (sh && sh.getLastRow() >= 1) {
      for (const [k, v] of sh.getRange(1, 1, sh.getLastRow(), 2).getValues()) {
        // a date typed into the sheet by hand comes back as a Date: keep it a plain day
        const d = v as { getTime?: () => number } | null;
        map[String(k)] = d && typeof d === 'object' && typeof d.getTime === 'function' ? formatLocal(d.getTime()).slice(0, 10) : String(v);
      }
    }
    const win = Number(map.mergeWindowMin);
    return {
      babyName: map.babyName || DEFAULT_SETTINGS.babyName,
      ...(map.babySex === 'girl' || map.babySex === 'boy' ? { babySex: map.babySex } : {}),
      ...(/^\d{4}-\d{2}-\d{2}$/.test(map.babyBirth?.replace(/^'/, '') ?? '') ? { babyBirth: map.babyBirth!.replace(/^'/, '') } : {}),
      mergeWindowMin: Number.isFinite(win) && map.mergeWindowMin !== '' && map.mergeWindowMin !== undefined ? win : DEFAULT_SETTINGS.mergeWindowMin,
      ...feedingFrom(map),
      ...tummyFrom(map),
      parents: [map.parent1 || DEFAULT_SETTINGS.parents[0], map.parent2 || DEFAULT_SETTINGS.parents[1]],
      medicines: this.readMedicines(),
      ...carersFrom(map),
      ...widgetFrom(map),
    };
  }
  private readMedicines(): Medicine[] {
    const sh = this.ss.getSheetByName(MEDICINES);
    if (!sh || sh.getLastRow() < 2) return [];
    const out: Medicine[] = [];
    for (const r of sh.getRange(2, 1, sh.getLastRow() - 1, MED_HEADER.length).getValues()) {
      const n = (v: unknown) => (v === '' || v === null ? 0 : Number(v));
      const day = (v: unknown) => {
        const x = v as { getTime?: () => number } | string | null;
        return x && typeof x === 'object' && typeof x.getTime === 'function' ? formatLocal(x.getTime()).slice(0, 10) : String(x ?? '').replace(/^'/, '');
      };
      const raw = { id: String(r[0]), name: String(r[1]), dose: String(r[2]), schedule: String(r[3]), timesPerDay: n(r[4]), everyHours: n(r[5]), minGapHours: n(r[6]), maxPerDay: n(r[7]), course: String(r[8] || 'none'), courseCount: n(r[9]), status: String(r[10] || 'active'), icon: String(r[12] ?? ''), doseUnit: String(r[13] ?? ''), courseUntil: day(r[14]), courseStart: day(r[15]) };
      const m = normalizeMedicine(raw);
      if (m.ok) out.push({ ...m.medicine, created: toLocal(r[11]) }); // a row broken by hand is skipped rather than breaking the app
    }
    return out;
  }
  private writeMedicines(list: readonly Medicine[]): void {
    const existing = this.ss.getSheetByName(MEDICINES);
    const sh = existing ?? this.ss.insertSheet(MEDICINES);
    if (!existing) writeReadme(this.ss); // a sheet set up before medicines existed gets the guide that explains them
    const blank = (v: number) => (v === 0 ? '' : v);
    // course_until and course_start are written as text ("'" keeps the sheet from turning them into dates); new columns only at the end
    const rows = list.map((m) => [m.id, m.name, m.dose, m.schedule, blank(m.timesPerDay), blank(m.everyHours), blank(m.minGapHours), blank(m.maxPerDay), m.course, blank(m.courseCount), m.status, toCell(m.created), m.icon, m.doseUnit, m.courseUntil ? `'${m.courseUntil}` : '', m.courseStart ? `'${m.courseStart}` : '']);
    sh.clear();
    sh.getRange(1, 1, 1, MED_HEADER.length).setValues([MED_HEADER]);
    if (rows.length) sh.getRange(2, 1, rows.length, MED_HEADER.length).setValues(rows);
  }
  setSettings(s: Settings): void {
    timed('write', () => {
      this.writeSettings(s);
      SpreadsheetApp.flush();
    });
    // a new settings version: every stored copy is void from now on (the next read takes the sheet and stores a fresh one)
    const ver = String(Number(P().SETTINGS_REV ?? '0') + 1);
    timed('props', () => props().setProperty('SETTINGS_REV', ver));
    P().SETTINGS_REV = ver;
  }
  private writeSettings(s: Settings): void {
    const sh = this.ss.getSheetByName(SETTINGS) ?? this.ss.insertSheet(SETTINGS);
    const rows = [
      ['babyName', s.babyName],
      ['mergeWindowMin', s.mergeWindowMin],
      ['parent1', s.parents[0]],
      ['parent2', s.parents[1]],
      ['babySex', s.babySex ?? ''],
      // written as text ("'" keeps the sheet from turning it into a date)
      ['babyBirth', s.babyBirth ? `'${s.babyBirth}` : ''],
      // (F18) the kinds of feeding and the default amount per bottle kind; empty until the parents change them
      ['feedBreast', s.feeding ? s.feeding.breast : ''],
      ['feedExpressed', s.feeding ? s.feeding.expressed : ''],
      ['feedFormula', s.feeding ? s.feeding.formula : ''],
      ['mlExpressed', s.feeding ? s.feeding.expressedMl : ''],
      ['mlFormula', s.feeding ? s.feeding.formulaMl : ''],
      // (F21) tummy time: empty until the parents turn it on
      ['tummyOn', s.tummy ? s.tummy.on : ''],
      ['tummyGoal', s.tummy ? s.tummy.goal : ''],
      // (F22) whether a new bottle of each kind starts with its default amount; empty = never chosen (measured)
      ['measureExpressed', s.feeding?.expressedMeasure ?? ''],
      ['measureFormula', s.feeding?.formulaMeasure ?? ''],
      // (F30) the pumping button on or off; empty until the parents turn it on
      ['feedPump', s.feeding?.pump ?? ''],
      // (F29) the permanent caregivers' names and the renames (old -> new, JSON); empty until the parents add someone
      ['carer1', asText(s.carers?.[0] ?? '')],
      ['carer2', asText(s.carers?.[1] ?? '')],
      ['renamed', s.renamed && Object.keys(s.renamed).length ? JSON.stringify(s.renamed) : ''],
      // (F33) each parent's insights for their widget, question ids joined by ","; empty = none
      ['widgetQs1', (s.widgetQs1 ?? []).join(',')],
      ['widgetQs2', (s.widgetQs2 ?? []).join(',')],
    ];
    sh.getRange(1, 1, rows.length, 2).setValues(rows);
    this.writeMedicines(s.medicines);
  }
  /** (F29) the caregivers' keys and codes, as hashes: one script property, read with the request's one properties call */
  people(): People {
    return parsePeople(P().PEOPLE);
  }
  setPeople(p: People): void {
    const json = JSON.stringify(p);
    timed('props', () => props().setProperty('PEOPLE', json));
    P().PEOPLE = json;
  }
  sheetUrl(): string {
    if (FAMILY) return ''; // the sheet lives in the owner's Drive: a family's phone gets no link (core also drops it)
    return this.ss.getUrl();
  }
  revision(): string {
    return P().REV ?? '0';
  }
  /** The revision and the journal of recent changes move together, in one call (both read under the lock: it drops the snapshot). */
  bump(change?: Change): void {
    const prev = P().REV ?? '0';
    const next = String(Number(prev) + 1);
    const journal = JSON.stringify(record(parseJournal(P().JOURNAL), prev, next, change));
    timed('props', () => props().setProperties({ REV: next, JOURNAL: journal }));
    P().REV = next;
    P().JOURNAL = journal;
  }
  private consentSheet(create: boolean): GoogleAppsScript.Spreadsheet.Sheet | null {
    const sh = this.ss.getSheetByName(CONSENT);
    if (sh || !create) return sh;
    const made = this.ss.insertSheet(CONSENT);
    made.getRange(1, 1, 1, CONSENT_HEADER.length).setValues([CONSENT_HEADER]).setFontWeight('bold');
    made.setFrozenRows(1);
    made.getRange(2, 1, made.getMaxRows() - 1, 1).setNumberFormat(DATE_FORMAT);
    return made;
  }
  consentIds(): string[] {
    const sh = this.consentSheet(false);
    const last = sh ? sh.getLastRow() : 0;
    if (!sh || last < 2) return [];
    return timed('read', () => sh.getRange(2, CONSENT_HEADER.length, last - 1, 1).getValues()).map((r) => fromText(r[0]));
  }
  consentAdd(c: ConsentRecord): void {
    const sh = this.consentSheet(true)!;
    timed('write', () => {
      sh.appendRow([toCell(c.created), asText(c.user), c.role === 'carer' ? 'מטפל' : 'הורה', asText(c.install), c.version, c.usage ? 'כן' : 'לא', asText(c.id)]);
      SpreadsheetApp.flush();
    });
  }
  /** (F33) One write of one parent's rows: always `WIDGET_MAX` rows (blank ones clear what was there); the other parent's stay. */
  widgetSave(parent: number, lines: readonly WidgetLine[], at: string): void {
    let sh = this.ss.getSheetByName(WIDGET);
    // (review) a tab from the first, shared build (6 columns, no `parent`) gets the new header and formats once
    const old = !!sh && sh.getLastColumn() < WIDGET_HEADER.length;
    if (old) sh!.clear();
    if (!sh || old) {
      sh = sh ?? this.ss.insertSheet(WIDGET);
      sh.getRange(1, 1, 1, WIDGET_HEADER.length).setValues([WIDGET_HEADER]).setFontWeight('bold');
      sh.setFrozenRows(1);
      sh.getRange(2, 6, WIDGET_MAX * 2, 2).setNumberFormat(DATE_FORMAT);
    }
    const rows = Array.from({ length: WIDGET_MAX }, (_, i) => {
      const l = lines[i];
      return l ? [parent + 1, l.id, l.cat, asText(l.q), asText(l.v), l.until ? toCell(formatLocal(l.until)) : '', toCell(at)] : [parent + 1, '', '', '', '', '', ''];
    });
    const tab = sh;
    timed('write', () => {
      tab.getRange(2 + parent * WIDGET_MAX, 1, WIDGET_MAX, WIDGET_HEADER.length).setValues(rows);
      SpreadsheetApp.flush();
    });
  }
  private visitSheet(create: boolean): GoogleAppsScript.Spreadsheet.Sheet | null {
    const sh = this.ss.getSheetByName(VISIT);
    if (sh || !create) return sh;
    const made = this.ss.insertSheet(VISIT);
    made.getRange(1, 1, 1, VISIT_HEADER.length).setValues([VISIT_HEADER]).setFontWeight('bold');
    made.setFrozenRows(1);
    made.getRange(2, 1, made.getMaxRows() - 1, 1).setNumberFormat(DATE_FORMAT);
    return made;
  }
  /** (owner, F17) A deleted question's row is emptied, not removed (as feedback): an empty row is skipped here. */
  visitAll(): VisitQuestion[] {
    const sh = this.visitSheet(false);
    const last = sh ? sh.getLastRow() : 0;
    if (!sh || last < 2) return [];
    return timed('read', () => sh.getRange(2, 1, last - 1, VISIT_HEADER.length).getValues())
      .filter((r) => r[3] !== '' && r[2] !== '')
      .map((r) => ({ created: toLocal(r[0]), user: String(r[1] ?? ''), text: fromText(r[2]), id: String(r[3] ?? ''), ...(r[4] !== '' && r[4] != null ? { edited: toLocal(r[4]) } : {}) }));
  }
  visitAdd(q: VisitQuestion): void {
    const sh = this.visitSheet(true)!;
    timed('write', () => {
      sh.appendRow([toCell(q.created), q.user, asText(q.text), q.id]);
      SpreadsheetApp.flush();
    });
  }
  visitEdit(id: string, text: string, edited: string): boolean {
    const sh = this.visitSheet(false);
    const last = sh ? sh.getLastRow() : 0;
    if (!sh || last < 2) return false;
    const at = timed('read', () => sh.getRange(2, 4, last - 1, 1).getValues()).findIndex((r) => String(r[0] ?? '') === id);
    if (at < 0) return false;
    timed('write', () => {
      if (sh.getRange(1, 5).getValue() === '') sh.getRange(1, 5).setValue(VISIT_HEADER[4]!).setFontWeight('bold');
      sh.getRange(at + 2, 3).setValue(asText(text));
      sh.getRange(at + 2, 5).setNumberFormat(DATE_FORMAT).setValue(toCell(edited));
      SpreadsheetApp.flush();
    });
    return true;
  }
  visitDelete(ids: readonly string[]): void {
    const sh = this.visitSheet(false);
    const last = sh ? sh.getLastRow() : 0;
    if (!sh || last < 2) return;
    timed('write', () => {
      const col = sh.getRange(2, 4, last - 1, 1).getValues();
      col.forEach((r, i) => {
        if (ids.includes(String(r[0] ?? ''))) sh.getRange(i + 2, 1, 1, VISIT_HEADER.length).clearContent();
      });
      SpreadsheetApp.flush();
    });
  }
  private feedbackSheet(create: boolean): GoogleAppsScript.Spreadsheet.Sheet | null {
    const sh = this.ss.getSheetByName(FEEDBACK);
    if (sh || !create) return sh;
    const made = this.ss.insertSheet(FEEDBACK);
    made.getRange(1, 1, 1, FB_HEADER.length).setValues([FB_HEADER]).setFontWeight('bold');
    made.setFrozenRows(1);
    made.getRange(2, 2, made.getMaxRows() - 1, 1).setNumberFormat(DATE_FORMAT);
    return made;
  }
  feedbackAll(): FeedbackItem[] {
    const sh = this.feedbackSheet(false);
    const last = sh ? sh.getLastRow() : 0;
    if (!sh || last < 2) return [];
    const kinds = Object.entries(FB_KIND);
    return timed('read', () => sh.getRange(2, 1, last - 1, FB_HEADER.length).getValues())
      .filter((r) => r[0] !== '' && r[7] !== '')
      .map((r) => ({
        no: Number(r[0]),
        created: toLocal(r[1]),
        user: String(r[2] ?? ''),
        kind: (kinds.find(([, label]) => label === r[3])?.[0] ?? 'other') as FeedbackKind,
        text: fromText(r[4]),
        version: String(r[5] ?? ''),
        log: fromText(r[6]),
        id: String(r[7] ?? ''),
      }));
  }
  feedbackAdd(item: Omit<FeedbackItem, 'no'>): FeedbackItem {
    const no = Number(P().FEEDBACK_SEQ ?? '0') + 1; // read under the lock (the lock drops the snapshot)
    const sh = this.feedbackSheet(true)!;
    timed('write', () => {
      sh.appendRow([no, toCell(item.created), item.user, FB_KIND[item.kind], asText(item.text), item.version, asText(item.log), item.id]);
      SpreadsheetApp.flush();
    });
    timed('props', () => props().setProperty('FEEDBACK_SEQ', String(no)));
    P().FEEDBACK_SEQ = String(no);
    return { ...item, no };
  }
  /** (owner, family servers) Request counts per day over every phone (numbers only), read from the usage tab. */
  usageTotals(dates: readonly string[]): UsageTotal[] {
    const out = dates.map((date) => ({ date, requests: 0, ops: 0, phones: 0 }));
    const sh = this.ss.getSheetByName(USAGE);
    const last = sh ? sh.getLastRow() : 0;
    if (!sh || last < 2) return out;
    const width = sh.getLastColumn();
    const values = timed('read', () => sh.getRange(1, 1, last, width).getValues());
    const header = values[0]!.map((h) => String(h ?? ''));
    const col = (k: string) => header.indexOf(USAGE_LABELS[k]!);
    const [req, ops] = [col('sync.requests'), col('sync.ops')];
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
    const phones = new Map<string, Set<string>>();
    for (const r of values.slice(1)) {
      const date = String(r[0] ?? '').replace(/^'/, '');
      const day = out.find((d) => d.date === date);
      if (!day) continue;
      if (req >= 0) day.requests += num(r[req]);
      if (ops >= 0) day.ops += num(r[ops]);
      (phones.get(date) ?? phones.set(date, new Set()).get(date)!).add(String(r[2] ?? ''));
    }
    for (const d of out) d.phones = phones.get(d.date)?.size ?? 0;
    return out;
  }
  /** (owner, F15 option B) The usage rows of these dates, read back into counter and question keys (`handle` hides the names). */
  usageRows(dates: readonly string[]): UsageStored[] {
    const sh = timed('read', () => this.ss.getSheetByName(USAGE));
    const last = sh ? timed('read', () => sh.getLastRow()) : 0;
    if (!sh || last < 2) return [];
    const values = timed('read', () => sh.getRange(1, 1, last, sh.getLastColumn()).getValues());
    const header = values[0]!.map((h) => String(h ?? ''));
    const byLabel = new Map(Object.entries(USAGE_LABELS).map(([k, label]) => [label, k]));
    const byQuestion = new Map(Object.keys(USAGE_QUESTIONS).map((k) => [questionColumn(k), k]));
    const stateOf = new Map(Object.entries(QUESTION_STATES).map(([k, label]) => [label as string, k]));
    const out: UsageStored[] = [];
    for (const r of values.slice(1)) {
      const date = String(r[0] ?? '').replace(/^'/, '');
      if (!dates.includes(date)) continue;
      const counts: Record<string, number> = {};
      const states: Record<string, string> = {};
      header.forEach((h, i) => {
        if (i < USAGE_FIXED.length) return;
        const v = r[i];
        const k = byLabel.get(h);
        if (k !== undefined && typeof v === 'number' && v > 0) counts[k] = v;
        const q = byQuestion.get(h);
        const st = q !== undefined ? stateOf.get(String(v ?? '')) : undefined;
        if (q !== undefined && st) states[q] = st;
      });
      out.push({ date, user: String(r[1] ?? ''), install: String(r[2] ?? ''), version: String(r[3] ?? ''), counts, ...(Object.keys(states).length ? { states } : {}) });
    }
    return out;
  }
  /** No lock: each phone writes only its own rows (date, parent, phone), and a beacon is never waited for. */
  usageSave(user: string, install: string, version: string, days: readonly UsageDay[], now: string): void {
    timed('write', () => {
      let sh = this.ss.getSheetByName(USAGE);
      // a tab has 26 columns at first; a range beyond them is refused, so make room before writing wider rows
      const room = (s: GoogleAppsScript.Spreadsheet.Sheet, n: number) => {
        const max = s.getMaxColumns();
        if (n > max) s.insertColumnsAfter(max, n - max);
      };
      if (!sh) {
        sh = this.ss.insertSheet(USAGE);
        const all = [...USAGE_FIXED, ...Object.values(USAGE_LABELS), ...Object.keys(USAGE_QUESTIONS).map(questionColumn)];
        room(sh, all.length);
        sh.getRange(1, 1, 1, all.length).setValues([all]).setFontWeight('bold');
        sh.setFrozenRows(1);
      }
      const header = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), USAGE_FIXED.length)).getValues()[0]!.map((h) => String(h ?? ''));
      const width = header.length;
      for (const d of days) for (const k of Object.keys(d.counts)) if (!header.includes(USAGE_LABELS[k]!)) header.push(USAGE_LABELS[k]!);
      for (const d of days) for (const k of Object.keys(d.states ?? {})) if (!header.includes(questionColumn(k))) header.push(questionColumn(k));
      if (header.length > width) {
        room(sh, header.length);
        sh.getRange(1, 1, 1, header.length).setValues([header]);
      }
      const last = sh.getLastRow();
      const keys = last >= 2 ? sh.getRange(2, 1, last - 1, 3).getValues().map((r) => r.map((v) => String(v ?? '').replace(/^'/, ''))) : [];
      const byLabel = new Map(Object.entries(USAGE_LABELS).map(([k, label]) => [label, k]));
      const byQuestion = new Map(Object.keys(USAGE_QUESTIONS).map((k) => [questionColumn(k), k]));
      for (const d of days) {
        const row = header.map((h, i) => {
          if (i < USAGE_FIXED.length) return [`'${d.date}`, user, install, version, toCell(now)][i]!;
          const q = byQuestion.get(h);
          if (q !== undefined) return d.states?.[q] ? QUESTION_STATES[d.states[q]] : '';
          const k = byLabel.get(h);
          return k !== undefined && d.counts[k] ? d.counts[k]! : '';
        });
        const i = keys.findIndex((r) => r[0] === d.date && r[1] === user && r[2] === install);
        const at = i >= 0 ? i + 2 : keys.push([d.date, user, install]) + 1;
        sh.getRange(at, 1, 1, row.length).setValues([row]);
      }
      SpreadsheetApp.flush();
    });
  }
  /** Empties the tab below its titles (the numbering in FEEDBACK_SEQ goes on). Rows are cleared, not deleted: a sheet refuses to lose all its unfrozen rows. */
  feedbackClear(ids?: readonly string[]): void {
    const sh = this.feedbackSheet(false);
    const last = sh ? sh.getLastRow() : 0;
    if (!sh || last < 2) return;
    timed('write', () => {
      if (!ids) sh.getRange(2, 1, last - 1, FB_HEADER.length).clearContent();
      else {
        // only the items the owner has seen: one sent meanwhile stays (an emptied row is skipped by feedbackAll)
        const col = sh.getRange(2, 8, last - 1, 1).getValues();
        col.forEach((r, i) => {
          if (ids.includes(String(r[0] ?? ''))) sh.getRange(i + 2, 1, 1, FB_HEADER.length).clearContent();
        });
      }
      SpreadsheetApp.flush();
    });
  }
  /** Answered from the properties every request reads anyway: no sheet. A journal that does not end at REV is not used. */
  changesSince(rev: string): Since | null {
    return since(parseJournal(P().JOURNAL), rev, this.revision());
  }
}

function fatal(msg: string): never {
  throw new Error(msg);
}

const props = () => PropertiesService.getScriptProperties();
/**
 * A property value may hold about 9 KB, and Hebrew letters take two bytes each: settings longer than this many characters
 * (some twenty medicines) are simply not kept as a copy and are read from the sheet as before.
 */
const SETTINGS_CACHE_MAX = 4000;
/**
 * All script properties, read with ONE call per request (each call costs 20 to 400 ms). Taking the lock drops the snapshot,
 * so everything decided under the lock (the revision, the settings version) is read fresh.
 */
let snapshot: Record<string, string> | null = null;
function P(): Record<string, string> {
  return (snapshot ??= timed('props', () => props().getProperties()));
}

function deps(): Deps {
  const checkKey = makeCheckKey(P().API_KEY ?? null, __FIXED_KEY__);
  const store = new SheetStore();
  return {
    store,
    now: () => Date.now(),
    checkKey,
    crypto: { hash: sha256, newSecret: newKey },
    ...(FAMILY ? { familyServer: true, checkAdmin: makeCheckKey(P().ADMIN_KEY ?? null, '') } : {}),
    withLock: (fn) => {
      const lock = LockService.getScriptLock();
      timed('lock', () => lock.waitLock(10_000));
      snapshot = null; // someone may have written while we waited
      store.locked();
      try {
        return fn();
      } finally {
        timed('unlock', () => lock.releaseLock());
      }
    },
  };
}

/**
 * (owner, performance session) Stage 0 of the script-cache proposal (`REFACTOR_PLAN.md` section 8): measurement only. Times one
 * properties read next to script-cache reads and writes of values shaped like the ones a check would need (key, revision, an
 * 8 KB journal), on keys of its own, and removes them again. Nothing in the app calls it; the live test prints the numbers.
 */
function cacheProbe(): Record<string, unknown> {
  const cache = timed('cacheOpen', () => CacheService.getScriptCache());
  const values: Record<string, string> = { 'probe:key': 'k'.repeat(43), 'probe:rev': '12345', 'probe:journal': 'א'.repeat(4000) };
  const keys = Object.keys(values);
  timed('propsRead', () => props().getProperties());
  const miss = timed('cacheMiss', () => cache.getAll(keys));
  timed('cachePut', () => cache.putAll(values, 60));
  const hit = timed('cacheHit', () => cache.getAll(keys));
  timed('cacheHit', () => cache.getAll(keys));
  timed('cacheRemove', () => cache.removeAll(keys));
  return { ok: true, missed: Object.keys(miss).length === 0, found: Object.keys(hit).length };
}

/** The probe never breaks a request: whatever the cache does, the answer says so. */
function safeProbe(): Record<string, unknown> {
  try {
    return cacheProbe();
  } catch (e) {
    return { ok: false, error: 'server_error', detail: e instanceof Error ? e.message : String(e) };
  }
}

function json(o: unknown): GoogleAppsScript.Content.TextOutput {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

export function doPost(e: GoogleAppsScript.Events.DoPost): GoogleAppsScript.Content.TextOutput {
  let body: unknown = null;
  try {
    body = JSON.parse(e.postData.contents);
  } catch {
    body = null;
  }
  const t0 = Date.now();
  timer.reset();
  snapshot = null;
  const d = deps();
  const probe = typeof body === 'object' && body !== null && (body as { action?: unknown }).action === 'cacheProbe';
  const answer = probe ? (d.checkKey(String((body as { key?: unknown }).key ?? '')) ? safeProbe() : { ok: false, error: 'unauthorized' }) : handle(body, d);
  const debug = typeof body === 'object' && body !== null && (body as { debug?: unknown }).debug === true;
  // `ms`: our own time, so a phone can tell it from the time the trip itself takes
  return json({ ...answer, ms: Date.now() - t0, build: __BUILD__, ...(debug ? { t: timer.spent() } : {}) });
}

export function doGet(): GoogleAppsScript.Content.TextOutput {
  return json({ ok: true, app: 'babylog', version: API_VERSION });
}

const b64url = (s: string) =>
  Utilities.base64EncodeWebSafe(Utilities.newBlob(s).getBytes()).replace(/=+$/, '');

/** (F29) SHA-256 of a text, as hex (the caregivers' keys and codes are kept only as this) */
function sha256(s: string): string {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map((b) => ((b + 256) % 256).toString(16).padStart(2, '0'))
    .join('');
}

/** (F33) each parent's insights for their widget, from the Settings tab: known ids only (a hand edit cannot add another) */
function widgetFrom(map: Record<string, string>): Pick<Settings, WidgetKey> {
  const out: Pick<Settings, WidgetKey> = {};
  for (const k of WIDGET_KEYS) {
    const ids = widgetIds((map[k] ?? '').split(',').map((x) => x.trim()));
    if (ids.length) out[k] = ids;
  }
  return out;
}

/** (F29) the caregivers' names and the renames from the Settings tab */
function carersFrom(map: Record<string, string>): Pick<Settings, 'carers' | 'renamed'> {
  const carers = [map.carer1, map.carer2].map(fromText).filter(Boolean);
  let renamed: Record<string, string> | undefined;
  try {
    const r = map.renamed ? (JSON.parse(map.renamed) as unknown) : null;
    if (r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every((v) => typeof v === 'string')) renamed = r as Record<string, string>;
  } catch {
    /* a hand edit that broke it: no renames */
  }
  return { ...(carers.length ? { carers } : {}), ...(renamed && Object.keys(renamed).length ? { renamed } : {}) };
}

function newKey(): string {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

export function printInstallCode(): void {
  const key = props().getProperty('API_KEY');
  if (!key) {
    console.log('No key yet. Run setup() first.');
    return;
  }
  let url = __EXEC_URL__;
  if (!url) {
    try {
      url = ScriptApp.getService().getUrl() ?? '';
    } catch (err) {
      console.log(`Could not read the web app URL automatically (${String(err)}).`);
    }
  }
  if (!url) {
    console.log('The web app URL is not available here. Copy it from Deploy > Manage deployments (the one ending in /exec), then build the code as BL1. + base64url({"u":"<url>","k":"<key>"}).');
    console.log(`KEY: ${key}`);
    return;
  }
  if (!/\/exec$/.test(url)) {
    console.log('WARNING: this address (ending in /dev) only works for you inside this browser, not from phones or Siri.');
    console.log('Fix: Deploy > Manage deployments > copy the Web app URL (ends in /exec) and paste it in the app next to this code.');
  }
  console.log('Paste this setup code into the app (Settings screen on first launch):');
  console.log(encodeInstallCode(url, key, b64url));
  const admin = props().getProperty('ADMIN_KEY');
  if (FAMILY && admin) {
    console.log('');
    console.log('FOR THE OWNER ONLY (do not send it to the family): the admin code, for reading this family\'s feedback.');
    console.log('In the app: Settings > מתקדם > משוב > משפחות נוספות > הוספה. It opens the feedback only, never the log.');
    console.log(encodeAdminCode(url, admin, b64url));
  }
}

function writeReadme(ss: GoogleAppsScript.Spreadsheet.Spreadsheet): void {
  const readme = ss.getSheetByName(README) ?? ss.insertSheet(README);
  readme.clear();
  README_ROWS.forEach((r, i) => readme.getRange(i + 1, 1, 1, r.length).setValues([r]));
  readme.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  readme.setColumnWidth(1, 120);
  readme.setColumnWidth(2, 700);
}

/** One-time setup: creates the sheets, the secret key, and prints the setup code. */
export function setup(): void {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ_NAME);
  const events = ss.getSheetByName(EVENTS) ?? ss.insertSheet(EVENTS);
  if (events.getLastRow() === 0) {
    events.getRange(1, 1, 1, COLS).setValues([HEADER]).setFontWeight('bold');
    events.setFrozenRows(1);
    for (const c of [4, 5, 9, 10]) events.getRange(2, c, events.getMaxRows() - 1, 1).setNumberFormat(DATE_FORMAT);
    events.setColumnWidths(1, 1, 120);
    events.setColumnWidths(4, 2, 140);
    events.setColumnWidths(9, 2, 140);
  }
  const first = ss.getSheets()[0];
  if (first && first.getName() !== EVENTS && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  const store = new SheetStore();
  snapshot = null;
  store.setSettings(store.readSettings()); // from the sheet itself: this is how a hand edit of the settings tabs is taken in
  writeReadme(ss);
  if (!props().getProperty('API_KEY')) props().setProperty('API_KEY', newKey());
  if (FAMILY && !props().getProperty('ADMIN_KEY')) props().setProperty('ADMIN_KEY', newKey());
  printInstallCode();
}

/** Replaces the secret key (invalidates every installed copy of the app and shortcuts). */
export function rotateKey(): void {
  props().setProperty('API_KEY', newKey());
  printInstallCode();
}

// The build (scripts/build-server.ts) wraps this module and re-declares the entry points as plain
// top-level functions. The Apps Script editor only lists (and can run) functions declared that way.
