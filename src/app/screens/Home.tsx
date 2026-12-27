import { useMemo, useRef, useState } from 'preact/hooks';
import { tummyDay, tummyOf } from '../../shared/activity';
import { type BottleKind, bottleKindsOn, feedingOf } from '../../shared/bottle';
import { byTimeDesc, clock, elapsedHM, eventTime, forgottenWake, lastBottle, lastFeed, nextSide, openSleep, sleepState, wokeBy } from '../../shared/domain';
import { GENERIC_ICON, type Medicine, VITAMIN_D_ID, allDoneToday, doseWarnings, dosesPerDay, medicineToday, medsButtonState, nothingNow, todayText } from '../../shared/medicines';
import { localDate, parseLocal } from '../../shared/tz';
import type { BabyEvent } from '../../shared/types';
import { archiveMedicine, logBottle, logMedicine, quickLog, toggleSleep } from '../actions';
import { KIND_ICON, KIND_LABEL, type Kind, type Tone, eventIcon, eventLabel, kindOf, kindVariant, kindOfBottle, monthDayText, timeOf, toneOf } from '../labels';
import { engine, useEngine, useNow, useOlderDoses, withOlderDoses } from '../state';
import { parsePump, pumpAmountText, pumpOn } from '../../shared/pump';
import { ConfirmDose } from './ConfirmDose';
import { tummyDots } from './TummyWindow';
import { overlay } from '../overlay';
import { Emo } from '../Emo';
import type { IconVariant } from '../icons';
import { type BabyWords, babyWords } from '../words';

const LOCK_SAME_MS = 1500;
const LOCK_OTHERS_MS = 400;
const NEW_FOR_MS = 6_000;
/** (F26) how long a row just added keeps its easing-in class (longer than the motion itself) */
const ROW_IN_MS = 1_000;
/** (F26) more rows than this new at once (the first list on a new phone) do not ease in */
const MAX_ROWS_IN = 3;
/** How many rows the recent list shows. */
const RECENT_ROWS = 10;

const side = (s: string | null) => (s === 'left' ? 'שמאל' : s === 'right' ? 'ימין' : '');

interface RecentRow {
  key: string;
  e: BabyEvent;
  /** local time of this row */
  at: string;
  icon: string;
  /** (F25) which drawing of the icon (the wake-up's sun, the formula bottle, the right side) */
  v?: IconVariant | undefined;
  /** (F24) the colour family of the circle behind the icon, by day */
  tone: Tone;
  label: string;
  /** (owner, F30) a pump's amount, shown quieter beside its label (6A) */
  ml?: string | undefined;
  /** who marked this moment (feedback #4: a wake-up can be marked by the other parent) */
  who: string;
}

/**
 * The last 10 things that happened. A sleep is two moments here: "נרדם" when it started and "התעורר" when it ended (History keeps
 * one "שינה" row), so it is easy to check that a wake-up was logged. Tapping either opens the same sleep.
 */
function recentRows(events: readonly BabyEvent[], meds: readonly Medicine[], w: BabyWords): RecentRow[] {
  const rows: RecentRow[] = [];
  // walk the newest entries first: the sort below is stable, so rows in the same minute stay newest-entered first
  for (const e of [...events].reverse()) {
    if (e.type === 'sleep') {
      if (e.start) rows.push({ key: `${e.id}:s`, e, at: e.start, icon: '🌙', tone: 'sleep', label: w.fellAsleep, who: e.user });
      if (e.end) rows.push({ key: `${e.id}:e`, e, at: e.end, icon: '☀️', tone: 'wake', label: w.wokeUp, who: wokeBy(e), v: 'wake' });
    } else if (e.type === 'pump') {
      const p = parsePump(e.detail);
      rows.push({ key: e.id, e, at: e.start, icon: eventIcon(e, meds), v: kindVariant(kindOf(e)), tone: 'pump', label: KIND_LABEL[kindOf(e)], ml: p ? pumpAmountText(p) || undefined : undefined, who: e.user });
    } else rows.push({ key: e.id, e, at: e.start, icon: eventIcon(e, meds), v: kindVariant(kindOf(e)), tone: toneOf(kindOf(e)), label: eventLabel(e, meds), who: e.user });
  }
  return rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, RECENT_ROWS);
}

/** The medicines tile: one medicine shows its own state; several show what is missing, else the next allowed time, else "all given". */
function medsTile(meds: readonly Medicine[], events: readonly BabyEvent[], now: number, w: BabyWords) {
  const st = meds.map((m) => ({ m, t: medicineToday(m, events, now) }));
  if (meds.length === 1) {
    const { m, t } = st[0]!;
    // (owner, 9 Dec) every dose due today given: a star, "קיבל הכל" / "קיבלה הכל" and "כל הכבוד!" (the button keeps the time)
    const perDay = dosesPerDay(m);
    if (perDay !== null && t.count >= perDay) return { title: m.name, value: w.gotAll, sub: 'כל הכבוד!', warn: false, star: true };
    return {
      title: m.name,
      // "ניתן היום" once a day; "1 מתוך 2" several a day; (owner, F24) none yet: "עדיין לא קיבל" / "קיבלה", not a bare "עדיין לא"
      value: todayText(m, t.count) === 'עדיין לא' ? w.notYetGot : todayText(m, t.count),
      sub: t.nextAt !== null ? `הבאה מ-${clock(t.nextAt)}` : t.count > 0 && t.last ? timeOf(t.last.start) : '',
      warn: t.missing,
      star: false,
    };
  }
  const missing = st.filter((x) => x.t.missing);
  const next = st.map((x) => x.t.nextAt).filter((x): x is number => x !== null).sort((a, b) => a - b)[0];
  const courseEnded = st.some((x) => x.t.course?.done) ? 'מתן תרופה הסתיים' : '';
  // (owner, 9 Dec) everything due today given (and nothing waiting for a later dose): the star, as for one medicine
  if (!missing.length && next === undefined && allDoneToday(meds, events, now)) return { title: 'תוספים ותרופות', value: w.gotAll, sub: courseEnded || 'כל הכבוד!', warn: false, star: true };
  return {
    title: 'תוספים ותרופות',
    value: missing.length ? `חסר: ${missing[0]!.m.name}` : next !== undefined ? `הבאה מ-${clock(next)}` : 'הכל ניתן',
    sub: missing.length > 1 ? `ועוד ${missing.length - 1}` : courseEnded,
    warn: missing.length > 0,
    star: false,
  };
}

export function Home({ onEdit, onAddLate, onOpenMeds, onOpenBottle, onOpenTummy, onOpenPump, onAddPumpMl, onFixWake }: { onEdit: (e: BabyEvent, focus?: 'start' | 'end') => void; onAddLate: () => void; onOpenMeds: () => void; onOpenBottle: () => void; onOpenTummy: () => void; onOpenPump: () => void; onAddPumpMl: (e: BabyEvent) => void; onFixWake: (sleep: BabyEvent) => void }) {
  const { events, settings, arrived } = useEngine();
  const now = useNow(15_000);
  // After a tap the same button rests for 1.5 s (a double tap must not log twice); the others only for a moment, so
  // "פיפי" and then "נרדם" do not feel blocked.
  const [locked, setLocked] = useState(false);
  const [held, setHeld] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Medicine | null>(null);
  // (F26) rows and tummy dots that appeared since the last render ease in (for a moment); nothing moves when Home first shows
  const seen = useRef<{ keys: Set<string> | null; oldest: string; full: boolean; added: Map<string, number>; dots: number | null; pop: number | null }>({ keys: null, oldest: '', full: false, added: new Map(), dots: null, pop: null });

  const press = (id: string, fn: () => void) => {
    if (locked || held === id) return;
    fn();
    setLocked(true);
    setHeld(id);
    setFlash(id);
    setTimeout(() => setLocked(false), LOCK_OTHERS_MS);
    setTimeout(() => setHeld((h) => (h === id ? null : h)), LOCK_SAME_MS);
    setTimeout(() => setFlash(null), 350);
  };

  const today = localDate(now);
  const monthDay = monthDayText(settings.babyBirth, today);
  // (owner, F21) tummy time, while the family has it on. (owner, F24, 5 Dec: this replaces F21's "a quiet link, never a
  // button") a button of the grid beside the medicines, in plain sight as a gentle reminder; its dots under the label
  const tummy = tummyOf(settings);
  const tday = tummy.on ? tummyDay(events, today) : null;
  {
    // the dot that pops is the one that just filled: counted on the drawn dots (up to the goal), not on the times logged
    const m = seen.current;
    const filled = tday ? Math.min(tday.times, tummy.goal) : null;
    if (filled === null || m.dots === null || filled < m.dots) m.pop = null;
    else if (filled > m.dots) m.pop = filled - 1;
    m.dots = filled;
  }
  // (owner, F30) pumping, while the family has it on; a babysitter does not see it (a permanent caregiver does)
  const pump = pumpOn(settings) && engine.getConfig()?.role !== 'sitter';
  // (owner, 17 Dec) the "+ פרטים" (F32; "+ מ״ל" before) waits on every pump in the recent list until its amount is added (no reminder, nothing else):
  // a right and a left pumped one after the other each get their amount (it was on the newest pump only);
  // (F32) it asks for the amount and the minutes together, and goes once either is added
  const askMl = (e: BabyEvent) => {
    const p = pump && e.type === 'pump' ? parsePump(e.detail) : null;
    return !!p && p.ml === null && !p.min;
  };
  const feeding = feedingOf(settings);
  const bottleKinds = bottleKindsOn(feeding);
  // (F18) the feed tile shows the last feeding of any kind; (F30) the next side comes from nursing or a one-sided pump
  const lastNursing = lastFeed(events);
  const lastB = lastBottle(events);
  const last = lastB && (!lastNursing || eventTime(lastB) >= eventTime(lastNursing)) ? lastB : lastNursing;
  const next = nextSide(events);
  const sleep = sleepState(events);
  useOlderDoses();
  const meds = withOlderDoses(settings.medicines.filter((m) => m.status === 'active')); // (long courses: their older doses from the server)
  const w = babyWords(settings.babySex);
  const tile = meds.length ? medsTile(meds, events, now, w) : null;
  const recent = useMemo(() => recentRows(events, settings.medicines, w), [events, settings.medicines, w]);
  {
    // A row is new when it was not shown before, unless it only came into view: an older row that a delete or an undo
    // brought up from below the ten shown. Many rows at once (the first list on a new phone) do not move.
    const m = seen.current;
    const t = Date.now();
    if (m.keys) {
      const prev = m.keys;
      const fresh = recent.filter((r) => !prev.has(r.key) && (!m.full || r.at >= m.oldest));
      if (fresh.length <= MAX_ROWS_IN) for (const r of fresh) m.added.set(r.key, t);
    }
    for (const [k, at] of m.added) if (t - at > ROW_IN_MS) m.added.delete(k);
    m.keys = new Set(recent.map((r) => r.key));
    m.oldest = recent.length ? recent[recent.length - 1]!.at : '';
    m.full = recent.length >= RECENT_ROWS;
  }

  const ago = last ? `לפני ${elapsedHM(now - parseLocal(last.start))}` : '';
  // (owner, 7 Dec) a nursing reads "לפני 1:24" and below it "בצד שמאל" (it was "לפני 1:24 · שמאל", broken unevenly); a bottle
  // keeps one line
  const feedValue = !last ? '—' : last.type === 'bottle' ? (
    <>
      {ago} ·{' '}
      <span class="emo">
        <Emo s="🍼" v={kindVariant(kindOf(last))} />
      </span>
    </>
  ) : (
    <>
      {ago} <span class="tvl" data-testid="tile-feed-side">בצד {side(last.detail)}</span>
    </>
  );
  const feedSub = feeding.breast ? (next ? `הבאה: ${side(next)}` : 'אין עדיין') : lastB ? eventLabel(lastB) : 'אין עדיין';
  const sleepValue =
    sleep.state === 'asleep' ? `${w.asleepFor} ${elapsedHM(now - sleep.since)}` : sleep.since !== null ? `${w.awakeFor} ${elapsedHM(now - sleep.since)}` : '—';

  // A plain function (not a component defined here): a component type created on every render would make Preact
  // rebuild all the buttons each time, and a tap that straddles a re-render could be lost.
  const isNext = (kind: Kind) => (kind === 'feed_left' && next === 'left') || (kind === 'feed_right' && next === 'right');
  const kindButton = (kind: Kind, extra = '') => (
    <button
      key={kind}
      type="button"
      class={`big t-${toneOf(kind)} ${extra} ${flash === kind ? 'flash' : ''} ${isNext(kind) ? 'next' : ''}`}
      data-testid={`btn-${kind}`}
      disabled={locked || held === kind}
      onClick={() => press(kind, () => quickLog(kind))}
    >
      <span class="inner">
        {isNext(kind) && (
          // (owner) clearer than the frame alone; inside .inner so that on short screens it can hang just above the icon
          // (styles.css, visual QA 13 Dec) without moving it
          <span class="nexttag" data-testid="next-tag">
            הנקה הבאה
          </span>
        )}
        <span class="ico">
          <Emo s={KIND_ICON[kind]} v={kindVariant(kind)} />
        </span>
        <span class="lbl">{KIND_LABEL[kind]}</span>
      </span>
    </button>
  );

  // One medicine: its own icon and name, one tap logs it. Several: their icons (more than three: one friendly icon) above
  // "תרופות", and a tap opens the medicines window. None: no button at all.
  // (owner) when everything due today is given, the button says so (dashed, quiet, a ✓ instead of the icon); it works as before
  // (owner, F36) with an as-needed medicine beside them it stays active, and a line says the regular doses were given
  const medsButton = (list: readonly Medicine[]) => {
    const state = medsButtonState(list, events, now);
    const done = state === 'done';
    const faded = (m: Medicine) => nothingNow(m, events, now); // (owner, F36) until there is something to give again
    if (list.length === 1) {
      const m = list[0]!;
      const id = m.id === VITAMIN_D_ID ? 'vitamin_d' : 'med';
      const give = () => void logMedicine(m, true); // (owner) vitamin D is a medicine like any other
      const t = done ? medicineToday(m, events, now) : null;
      const perDay = dosesPerDay(m);
      return (
        <button
          type="button"
          class={`big t-meds ${flash === id ? 'flash' : ''} ${done ? 'done' : ''}`}
          data-testid={`btn-${id}`}
          data-done={done ? '1' : undefined}
          disabled={locked || held === id}
          // the parents' own limits say "not now": ask first (the only case with a second tap)
          onClick={() => (doseWarnings(m, events, now).length ? setConfirm(m) : press(id, give))}
        >
          {/* done: the ✓ beside the name, so two lines fit even on a short screen */}
          {!done && (
            <span class="ico">
              <span class={faded(m) ? 'given' : undefined}>
                <Emo s={m.icon} />
              </span>
            </span>
          )}
          <span class="lbl">
            {done && <span class="tick">✓ </span>}
            {m.name}
          </span>
          {t && (
            <span class="sub" data-testid="btn-meds-sub">
              {perDay === 1 && t.last ? `ניתן היום ${timeOf(t.last.start)}` : `${t.count} מתוך ${perDay} היום`}
            </span>
          )}
        </button>
      );
    }
    return (
      <button type="button" class={`big t-meds ${done ? 'done' : state === 'regular' ? 'regs' : ''}`} data-testid="btn-meds" data-done={done ? '1' : undefined} onClick={onOpenMeds}>
        {!done && (
          <span class="ico" data-testid="btn-meds-icons">
            {/* (owner) nothing to give of it now: its icon fades (F36: also until its gap passes); one icon for all fades with the last */}
            {list.length > 3
              ? <span class={list.every(faded) ? 'given' : undefined}><Emo s={GENERIC_ICON} /></span>
              : list.map((m) => (
                  <span key={m.id} class={faded(m) ? 'given' : undefined} data-given={faded(m) ? '1' : undefined}>
                    <Emo s={m.icon} />
                  </span>
                ))}
          </span>
        )}
        <span class="lbl">
          {done && <span class="tick">✓ </span>}
          תוספים ותרופות
        </span>
        {done && (
          <span class="sub" data-testid="btn-meds-sub">
            הכל ניתן היום
          </span>
        )}
        {state === 'regular' && (
          <span class="sub" data-testid="btn-meds-regular">
            ✓ המנות הקבועות ניתנו
          </span>
        )}
      </button>
    );
  };

  // (owner, F18) the feed row: nursing left and right, and a bottle button for the bottle kinds the family uses
  // (owner, 9 Dec) the icon of the kind it logs: formula alone shows the formula bottle; both kinds (the window chooses) the plain one
  const bottleButton = (testId: string, label: string, onClick: () => void, kind?: BottleKind) => (
    <button key={testId} type="button" class={`big t-bottle ${flash === testId ? 'flash' : ''}`} data-testid={`btn-${testId}`} disabled={locked || held === testId} onClick={onClick}>
      <span class="inner">
        <span class="ico">
          <Emo s="🍼" v={kind === 'formula' ? 'formula' : undefined} />
        </span>
        <span class="lbl">{label}</span>
      </span>
    </button>
  );
  // the row runs left to right (the nursing buttons keep their physical side); (owner) the bottle is on the left of them
  const feedButtons = feeding.breast
    ? [
        ...(bottleKinds.length === 0
          ? []
          : bottleKinds.length === 1
            ? [bottleButton('bottle', 'בקבוק', () => press('bottle', () => logBottle(bottleKinds[0]!)), bottleKinds[0])]
            : [bottleButton('bottle', 'בקבוק', onOpenBottle)]),
        kindButton('feed_left'),
        kindButton('feed_right'),
      ]
    : bottleKinds.map((k) => bottleButton(`bottle_${k}`, KIND_LABEL[kindOfBottle(k)], () => press(`bottle_${k}`, () => logBottle(k)), k));

  const asleep = sleep.state === 'asleep';
  const openStart = asleep ? openSleep(events)?.start : undefined;
  const forgotten = forgottenWake(events, now);
  // entries that just arrived from the other phone glow briefly
  const isNew = (id: string) => arrived.ids.has(id) && Date.now() - arrived.at < NEW_FOR_MS;
  return (
    <section class="home" data-testid="home">
      <div class={`status ${meds.length ? '' : 'two'}`}>
        <div class="tile" data-testid="tile-feed">
          {/* (owner, F24) "האכלה אחרונה" where the tile has room, else "האכלה" */}
          <div class="tl">
            האכלה<span class="tlx"> אחרונה</span>
          </div>
          <div class="tv">{feedValue}</div>
          <div class="ts" data-testid="tile-feed-sub">{feedSub}</div>
        </div>
        {forgotten ? (
          // (owner) open much longer than usual: probably a wake-up that was not logged; a tap opens it on waking up
          <button type="button" class="tile warn" data-testid="tile-sleep" onClick={() => onFixWake(forgotten)}>
            <div class="tl">
              <span class="emo">
                <Emo s="🌙" />
              </span>
            </div>
            <div class="tv">{sleepValue}</div>
            <div class="ts" data-testid="tile-sleep-sub">לסמן התעוררות?</div>
          </button>
        ) : (
          <div class="tile" data-testid="tile-sleep">
            {/* (owner, F24) no title: the moon or the sun says it, then "ישן כבר" / "ער כבר" */}
            <div class="tl">
              <span class="emo" data-testid="tile-sleep-icon">
                <Emo s={asleep ? '🌙' : '☀️'} v="wake" />
              </span>
            </div>
            <div class="tv">{sleepValue}</div>
            <div class="ts" data-testid="tile-sleep-sub">
              {/* (owner) while asleep: since when */}
              {asleep && openStart && `${w.fellAsleep} ב-${timeOf(openStart)}`}
            </div>
          </div>
        )}
        {tile && (
          <div class={`tile ${tile.warn ? 'warn' : ''}`} data-testid="tile-vitamin">
            <div class="tl">{tile.title}</div>
            <div class="tv" data-testid="tile-meds-value">
              {tile.value}
              {/* (owner, 9 Dec) the star at the end of the words */}
              {tile.star && (
                <>
                  {' '}
                  <span class="emo">
                    <Emo s="⭐" />
                  </span>
                </>
              )}
            </div>
            <div class="ts">{tile.sub}</div>
          </div>
        )}
      </div>

      <div class={`grid ${meds.length || tday ? '' : 'nomeds'}`}>
        {/* feed buttons keep their physical side: left on the left */}
        {/* (owner, F18) bottles: a third button beside the nursing buttons ("בקבוק"), or, without breastfeeding, a button per
            bottle kind in their place */}
        <div class={`feedrow ${feedButtons.length === 3 ? 'three' : feedButtons.length === 1 ? 'one' : ''} ${feeding.breast ? '' : 'stack'}`}>{feedButtons}</div>
        <div class="row2">
          {kindButton('wet')}
          {kindButton('poop')}
        </div>
        <div class="row2">
          {kindButton('both')}
          <button
            type="button"
            class={`big t-sleep sleep ${asleep ? 'asleep' : ''} ${flash === 'sleep' ? 'flash' : ''}`}
            data-testid="btn-sleep"
            disabled={locked || held === 'sleep'}
            onClick={() => press('sleep', toggleSleep)}
          >
            <span class="ico">
              <Emo s={asleep ? '☀️' : '🌙'} v="wake" />
            </span>
            <span class="lbl">{asleep ? w.wokeUp : w.fellAsleep}</span>
          </button>
        </div>
        {(meds.length > 0 || tday || pump) && (
          // (owner, F30) RTL: pumping on the right, the medicines in the middle, tummy time on the left
          <div class={`row1 ${['', '', 'two', 'three'][[pump, meds.length > 0, tday].filter(Boolean).length]}`}>
            {pump && (
              <button type="button" class="big t-pump" data-testid="open-pump" onClick={onOpenPump}>
                <span class="inner">
                  <span class="ico">
                    <Emo s={KIND_ICON.pump_left} />
                  </span>
                  <span class="lbl">שאיבה</span>
                </span>
              </button>
            )}
            {meds.length > 0 && medsButton(meds)}
            {tday && (
              <button type="button" class="big t-tummy" data-testid="open-tummy" onClick={onOpenTummy}>
                <span class="inner">
                  <span class="ico">
                    <Emo s={KIND_ICON.tummy} />
                  </span>
                  <span class="lbl">זמן בטן</span>
                  {tummyDots(tday.times, tummy.goal, seen.current.pop !== null && seen.current.pop === Math.min(tday.times, tummy.goal) - 1) ?? (tday.times > 0 && <span class="tcount" data-testid="tummy-count">{tday.times} היום</span>)}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <div class="lrow">
        <button type="button" class="link" data-testid="add-late" onClick={onAddLate}>
          {/* (owner, F24) by day a white button the width of the screen, the "+" in a small circle; the words are the same */}
          <span class="pic" aria-hidden="true">
            +
          </span>{' '}
          הוספה בדיעבד
        </button>
      </div>

      <ul class="recent" data-testid="recent">
        {/* (owner) on the day the baby turns a whole number of months: a quiet line at the top of the list, not an entry */}
        {monthDay && (
          <li class="mday" data-testid="month-day">
            <span class="emo">
              <Emo s="🎉" />
            </span>{' '}
            היום {settings.babyName} {settings.babySex === 'girl' ? 'בת' : 'בן'} {monthDay}
          </li>
        )}
        {recent.map(({ key, e, at, icon, v, tone, label, ml, who }) => (
          <li key={key} class="ritem">
            <button type="button" class={`rrow ${isNew(e.id) ? 'new' : seen.current.added.has(key) ? 'in' : ''}`} data-testid="recent-row" onClick={() => onEdit(e, key.endsWith(':e') ? 'end' : key.endsWith(':s') ? 'start' : undefined)}>
              <span class="ri emo">
                <span class={`dot t-${tone}`}>
                  <Emo s={icon} v={v} />
                </span>
              </span>
              {e.type === 'pump' ? (
                <span class={`rl pumprl ${ml !== undefined ? 'hasml' : ''}`}>
                  <span class="rlt">{label}</span>
                  {/* (owner, F30, 6A) the amount quieter: grey, regular weight */}
                  {ml !== undefined && <span class="mlv" data-testid="pump-ml">· {ml}</span>}
                  {/* (owner, F30, 4B; 17 Dec: on every pump; F32, 18 Dec: "+ פרטים", the amount and the minutes) until either is added; a span: the row is a button */}
                  {askMl(e) && (
                    <span
                      class="addml"
                      role="button"
                      tabIndex={0}
                      data-testid="add-ml"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onAddPumpMl(e);
                      }}
                    >
                      + פרטים
                    </span>
                  )}
                </span>
              ) : (
                <span class="rl">{label}</span>
              )}
              <span class="rt">{timeOf(at)}</span>
              <span class="rm">
                {who}
                {e.source === 'siri' && (
                  <>
                    {' '}
                    <span class="emo">
                      <Emo s="🎙" />
                    </span>
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
        {recent.length === 0 && <li class="empty">עדיין לא תועד כלום</li>}
      </ul>
      {confirm &&
        // drawn above the tab bar (see overlay.ts)
        overlay(
        <ConfirmDose
          medicine={confirm}
          warnings={doseWarnings(confirm, events, now)}
          last={medicineToday(confirm, events, now).last}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            logMedicine(confirm, true);
          }}
          onArchive={medicineToday(confirm, events, now).course?.done ? () => (setConfirm(null), archiveMedicine(confirm)) : undefined}
        />,
        )}
    </section>
  );
}
