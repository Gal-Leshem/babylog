import { useEffect, useState } from 'preact/hooks';
import { openSleep, overlappingSleep, wokeDetail } from '../../shared/domain';
import { localDate, parseLocal } from '../../shared/tz';
import { type BabyEvent, type EventCore, coreOf, previousOf } from '../../shared/types';
import { deleteEvent, deleteWake } from '../actions';
import { VITAMIN_D_ID } from '../../shared/medicines';
import { TUMMY_MINUTES, activityDetail, minutesText, parseActivity, tummyOf } from '../../shared/activity';
import { KIND_ICON, KIND_LABEL, type Kind, type Tone, kindVariant, bottleAmountText, bottleKindOf, dayName, errorText, eventLabel, fromKind, kindOf, kindOfBottle, nowLocal, pumpSideOf, timeOf } from '../labels';
import { PUMP_MAX_MINUTES, PUMP_MIN_MINUTES, parsePump, pumpAmountText, pumpDetail, pumpOn } from '../../shared/pump';
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML, BOTTLE_STEP_ML, bottleDetail, bottleKindsOn, defaultMl, feedingOf, measures, parseBottle } from '../../shared/bottle';
import { amountStepper, measureChoice } from './Amount';
import { count, engine, showToast, useEngine } from '../state';
import { DateField } from './DateField';
import { babyWords } from '../words';
import { Emo } from '../Emo';
import type { IconVariant } from '../icons';

const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
// (owner) no "today" / "yesterday" buttons: another day is chosen in the date field; these are the quick ones
const BACK: [string, number][] = [
  ['לפני 5 דק׳', 5],
  ['לפני 10 דק׳', 10],
  ['לפני 15 דק׳', 15],
  ['לפני 30 דק׳', 30],
  ['לפני שעה', 60],
  ['לפני שעתיים', 120],
];

/** A sleep has two moments; the form edits one at a time. */
export type Moment = 'start' | 'end';

/** How long the toast after adding, saving an edit or putting one back stays (owner: 3 s was too short, 6 s too long). */
const FORM_TOAST_MS = 4_500;

/** Takes back an edit: dropped if it has not been sent yet, otherwise the event is set back to `was`. */
function takeBack(opId: string, id: string, was: EventCore): void {
  const r = engine.undo(opId, { action: 'update', id, patch: was });
  if (!r.ok) showToast({ text: `לא נשמר: ${errorText(r.error, r.detail)}`, tone: 'error' }, 6000);
}

interface Props {
  mode: 'add' | 'edit';
  event?: BabyEvent;
  /** which moment of a sleep to show first (the row that was tapped: "נרדם" or "התעורר") */
  focus?: Moment;
  /** opened to record a forgotten wake-up: the wake-up side, no longer "still asleep" */
  wake?: boolean;
  onClose: () => void;
}

/**
 * (F32, owner 17-18 Dec 2026) The edit form picks the kind in two steps: a category (tiles in Home's order and tones), then the
 * options of the one chosen ("too many events to choose from"). A category with one option has no second row; switching to a
 * category with several chooses none of them (`cat:<id>`), so no wrong side is saved by mistake: save asks for one.
 */
interface Cat {
  id: 'feed' | 'diaper' | 'sleep' | 'pump' | 'meds' | 'tummy';
  label: string;
  tone: Tone;
  /** its kinds; the medicines' options are the family's medicines */
  kinds: readonly Kind[];
}
const CATS: readonly Cat[] = [
  { id: 'feed', label: 'האכלה', tone: 'feed', kinds: ['feed_left', 'feed_right', 'bottle_expressed', 'bottle_formula'] },
  { id: 'diaper', label: 'פיפי וקקי', tone: 'wet', kinds: ['wet', 'poop', 'both'] },
  { id: 'sleep', label: 'שינה', tone: 'sleep', kinds: ['sleep'] },
  { id: 'pump', label: 'שאיבה', tone: 'pump', kinds: ['pump_left', 'pump_right', 'pump_both'] },
  { id: 'meds', label: 'תוספים ותרופות', tone: 'meds', kinds: [] },
  { id: 'tummy', label: 'זמן בטן', tone: 'tummy', kinds: ['tummy'] },
];
/** the category's icon: its first kind's (the drawings a phone picked for pumping and tummy time follow) */
const catIcon = (c: Cat): { s: string; v?: IconVariant } =>
  c.id === 'meds' ? { s: '💊', v: 'supplements' } : c.id === 'diaper' ? { s: KIND_ICON.wet } : { s: KIND_ICON[c.kinds[0]!] };
/** inside a category its word is not repeated */
const SHORT: Partial<Record<Kind, string>> = { feed_left: 'שמאל', feed_right: 'ימין', pump_left: 'שמאל', pump_right: 'ימין', pump_both: 'שני הצדדים' };

export function EventForm({ mode, event, focus, wake, onClose }: Props) {
  const { events, settings } = useEngine();
  const w = babyWords(settings.babySex);
  const nowStr = nowLocal();
  const initStart = event?.start || nowStr;
  // what is being recorded: one of the kinds, or a medicine ("med:<id>"; vitamin D is "med:vitamin_d")
  const feeding = feedingOf(settings);
  const [sel, setSelState] = useState<string>(() =>
    event?.type === 'vitamin_d' ? `med:${VITAMIN_D_ID}` : event?.type === 'medicine' ? `med:${event.detail}` : event ? kindOf(event) : feeding.breast ? 'feed_left' : kindOfBottle(bottleKindsOn(feeding)[0] ?? 'formula'),
  );
  // (owner, F18) a bottle: how much was given and how much was left in it (both with − / +; the leftover starts at 0)
  const was = event?.type === 'bottle' ? parseBottle(event.detail) : null;
  const [given, setGiven] = useState(() => was?.given ?? defaultMl(feeding, bottleKindOf(sel as Kind) ?? 'formula'));
  // (owner, F22) with an amount or "ללא מדידה": the entry's own, or a new bottle as its kind is set in Settings
  const [measured, setMeasured] = useState(() => (was ? was.given !== null : measures(feeding, bottleKindOf(sel as Kind) ?? 'formula')));
  const [left, setLeft] = useState(was?.left ?? 0);
  // (owner, F21) tummy time: about how many minutes; a new one has none chosen until a chip is tapped
  const wasTummy = event?.type === 'activity' ? parseActivity(event.detail) : null;
  const [mins, setMins] = useState<number | null>(wasTummy?.minutes ?? null);
  // (owner, F30) a pump's amount: optional, an empty field (no number suggested)
  const wasPump = event?.type === 'pump' ? parsePump(event.detail) : null;
  const [pumpMl, setPumpMl] = useState(wasPump?.ml ? String(wasPump.ml) : '');
  // (F32) and how many minutes it lasted, optional the same way
  const [pumpMin, setPumpMin] = useState(wasPump?.min ? String(wasPump.min) : '');
  const setSel = (next: string) => {
    const b = bottleKindOf(next as Kind);
    // every bottle starts from the default of its kind (the entry's own amount when it is that kind already)
    if (b && b !== bottleKindOf(sel as Kind)) {
      const own = was?.kind === b ? was : null;
      setGiven(own?.given ?? defaultMl(feeding, b));
      setLeft(own ? own.left : 0);
      setMeasured(own ? own.given !== null : measures(feeding, b));
    }
    setSelState(next);
  };
  const medId = sel.startsWith('med:') ? sel.slice(4) : null;
  // (F32) a category chosen, its option not yet
  const pending = sel.startsWith('cat:') ? sel.slice(4) : null;
  const kind: Kind = pending !== null ? 'other' : medId === null ? (sel as Kind) : medId === VITAMIN_D_ID ? 'vitamin_d' : 'medicine';
  // active medicines, plus the one this entry belongs to even if it was archived since
  const medChoices = settings.medicines.filter((m) => m.status === 'active' || m.id === medId);
  const [sDate, setSDate] = useState(initStart.slice(0, 10));
  const [sTime, setSTime] = useState(timeOf(initStart));
  // The "X minutes ago" button that set the time, and the time it set: it stays lit exactly as long as the time is still that one
  // (a late event from the phone's time wheel with the same value cannot switch it off; a change by hand does).
  const [quick, setQuick] = useState<{ moment: Moment; mins: number; at: string } | null>(null);
  const [moment, setMoment] = useState<Moment>(focus ?? (event?.type === 'sleep' && !event.start ? 'end' : 'start'));
  const [unknownStart, setUnknownStart] = useState(Boolean(event && event.type === 'sleep' && !event.start));
  const initEnd = event?.end || nowStr;
  // A new sleep added after the fact is usually a baby who fell asleep a little while ago and is still asleep, so that is the
  // default (otherwise it was saved as over and the home button stayed on "נרדם"). If a sleep is already open, the added one
  // must be a finished one, so then the end time is asked for.
  const [stillAsleep, setStillAsleep] = useState(wake ? false : event ? event.type === 'sleep' && !event.end && Boolean(event.start) : !openSleep(events));
  const [eDate, setEDate] = useState(initEnd.slice(0, 10));
  const [eTime, setETime] = useState(timeOf(initEnd));
  const [note, setNote] = useState(event?.note ?? '');
  const [error, setError] = useState('');
  // the overlap warning was shown: the next tap on save saves anyway (any change to the times asks again)
  const [overlapOk, setOverlapOk] = useState(false);
  useEffect(() => setOverlapOk(false), [sDate, sTime, eDate, eTime, stillAsleep, unknownStart, sel]);
  // the same for deleting a wake-up that reopens a sleep overlapping another one
  const [wakeDelOk, setWakeDelOk] = useState(false);

  const today = localDate(Date.now());
  const isSleep = kind === 'sleep';
  // (F18) the kinds of feeding the family uses (an entry of a kind turned off since still shows its own)
  const offered = (k: Kind) => {
    if (k === 'feed_left' || k === 'feed_right') return feeding.breast || event?.type === 'feed';
    if (k === 'tummy') return tummyOf(settings).on || event?.type === 'activity';
    if (pumpSideOf(k)) return pumpOn(settings) || event?.type === 'pump';
    const b = bottleKindOf(k);
    return b ? feeding[b] : true;
  };

  // (F32) the categories this family uses (or this entry is), each with its options; the chosen one shows them
  const optionsOf = (c: Cat): string[] => (c.id === 'meds' ? medChoices.map((m) => `med:${m.id}`) : c.kinds.filter((k) => offered(k) || k === sel));
  const cats = CATS.filter((c) => optionsOf(c).length > 0);
  const cat = pending !== null ? cats.find((c) => c.id === pending) : cats.find((c) => optionsOf(c).includes(sel));
  const options = cat ? optionsOf(cat) : [];
  const pickCat = (c: Cat) => {
    if (c === cat) return;
    const o = optionsOf(c);
    setSel(o.length === 1 ? o[0]! : `cat:${c.id}`);
  };
  const medOf = (v: string) => medChoices.find((m) => `med:${m.id}` === v);
  const optionText = (v: string) => (v.startsWith('med:') ? (medOf(v)?.name ?? KIND_LABEL.medicine) : (SHORT[v as Kind] ?? KIND_LABEL[v as Kind]));
  // the test ids stay those of the one-step chips (`kind-feed_left`, `kind-vitamin_d`, `kind-med-<id>`)
  const optionTestId = (v: string) => (v === `med:${VITAMIN_D_ID}` ? 'kind-vitamin_d' : v.startsWith('med:') ? `kind-med-${v.slice(4)}` : `kind-${v}`);
  const optionView = (v: string) => (
    <>
      <span class="emo">{v.startsWith('med:') ? <Emo s={medOf(v)?.icon ?? '💊'} /> : <Emo s={KIND_ICON[v as Kind]} v={kindVariant(v as Kind)} />}</span> <bdi>{optionText(v)}</bdi>
    </>
  );

  const setBack = (m: Moment, mins: number) => {
    const t = nowLocal(Date.now() - mins * 60_000);
    if (m === 'start') {
      setSDate(t.slice(0, 10));
      setSTime(timeOf(t));
      setUnknownStart(false);
    } else {
      setEDate(t.slice(0, 10));
      setETime(timeOf(t));
      setStillAsleep(false);
    }
    setQuick({ moment: m, mins, at: t });
  };
  const valueOf = (m: Moment) => (m === 'start' ? `${sDate} ${sTime}` : `${eDate} ${eTime}`);
  const lit = (m: Moment, mins: number) => quick !== null && quick.moment === m && quick.mins === mins && quick.at === valueOf(m);

  // One moment's date, time and quick buttons (a plain function returning JSX, not a component).
  const timeEditor = (m: Moment, label: string) => {
    const [date, time, setDate, setTime] = m === 'start' ? [sDate, sTime, setSDate, setSTime] : [eDate, eTime, setEDate, setETime];
    return (
      <>
        <label class="fl">{label}</label>
        <div class="when">
          <DateField testId={`${m}-date`} value={date} max={today} onChange={setDate} />
          <input type="time" data-testid={`${m}-time`} value={time} onInput={(e) => setTime((e.target as HTMLInputElement).value)} />
        </div>
        <div class="chips small">
          {BACK.map(([text, mins]) => (
            <button type="button" key={mins} class={`chip ${lit(m, mins) ? 'on' : ''}`} aria-pressed={lit(m, mins)} data-testid={m === 'start' ? `back-${mins}` : `end-back-${mins}`} onClick={() => setBack(m, mins)}>
              {text}
            </button>
          ))}
        </div>
      </>
    );
  };
  const when = (date: string, time: string) => (date === today ? time : `${time} · ${dayName(date, today)}`);

  const overlapText = (other: BabyEvent, ask: string) =>
    `חופף לשינה אחרת (${w.fellAsleep} ${when(other.start.slice(0, 10), timeOf(other.start))}${other.end ? ` · ${w.wokeUp} ${when(other.end.slice(0, 10), timeOf(other.end))}` : ` · ${w.stillAsleep}`}). ${ask}`;

  // (owner) the delete button follows the side of the sleep shown: on the wake-up side of a sleep that has both moments it
  // deletes only the wake-up (the sleep is open again); on the falling-asleep side the whole sleep. Other entries: as before.
  const delWake = mode === 'edit' && event?.type === 'sleep' && Boolean(event.start) && Boolean(event.end) && moment === 'end';
  const delLabel = event?.type === 'sleep' && event.start ? (delWake ? (wakeDelOk ? 'למחוק בכל זאת' : 'מחיקת ההתעוררות') : 'מחיקת השינה') : 'מחיקה';
  const remove = () => {
    if (!event) return;
    if (!delWake) {
      deleteEvent(event);
      return onClose();
    }
    // reopening it makes it last until now: say so once when that overlaps another sleep (a still open one is refused anyway)
    if (!wakeDelOk && !openSleep(events.filter((e) => e.id !== event.id))) {
      const other = overlappingSleep(events, parseLocal(event.start), Date.now(), Date.now(), event.id);
      if (other) {
        setWakeDelOk(true);
        return setError(overlapText(other, 'למחוק בכל זאת?'));
      }
    }
    const r = deleteWake(event);
    if (r) return setError(r.error);
    onClose();
  };

  const save = () => {
    if (pending !== null) return setError(`נשאר לבחור: ${options.map(optionText).join(' / ')}`);
    const start = isSleep && unknownStart ? '' : `${sDate} ${sTime}`;
    const end = isSleep && !stillAsleep ? `${eDate} ${eTime}` : '';
    if (Number.isNaN(parseLocal(start || end))) return setError('תאריך או שעה לא תקינים');
    if (start && end && parseLocal(end) < parseLocal(start)) {
      setMoment('end');
      return setError(errorText('invalid_event', 'end is before start'));
    }
    // (owner) a sleep that overlaps another one is probably a mistake: say so once; a second tap saves anyway
    if (kind === 'sleep' && start && !overlapOk) {
      const other = overlappingSleep(events, parseLocal(start), end ? parseLocal(end) : Date.now(), Date.now(), event?.id);
      if (other) {
        setOverlapOk(true);
        return setError(overlapText(other, 'לשמור בכל זאת?'));
      }
    }
    if (kind === 'tummy' && mins === null) return setError('כמה זמן היה, בערך?');
    const side = pumpSideOf(kind);
    const ml = pumpMl.trim() === '' ? null : Number(pumpMl.trim());
    if (side && ml !== null && !(Number.isInteger(ml) && ml >= BOTTLE_MIN_ML && ml <= BOTTLE_MAX_ML)) return setError(`כמות בין ${BOTTLE_MIN_ML} ל-${BOTTLE_MAX_ML} מ״ל`);
    const min = pumpMin.trim() === '' ? null : Number(pumpMin.trim());
    if (side && min !== null && !(Number.isInteger(min) && min >= PUMP_MIN_MINUTES && min <= PUMP_MAX_MINUTES)) return setError(`משך בין ${PUMP_MIN_MINUTES} ל-${PUMP_MAX_MINUTES} דקות`);
    const pump = side ? { side, ml, min } : null;
    const { type, detail: kindDetail } = fromKind(kind);
    const bk = bottleKindOf(kind);
    const bottle = bk ? (measured ? { kind: bk, given, left: Math.min(left, given) } : { kind: bk, given: null, left: 0 }) : null;
    const tummy = kind === 'tummy' && mins !== null ? { id: 'tummy' as const, minutes: mins } : null;
    const detail = kind === 'medicine' ? medId! : bottle ? bottleDetail(bottle) : tummy ? activityDetail(tummy) : pump ? pumpDetail(pump) : kindDetail;
    const label =
      medId !== null
        ? (settings.medicines.find((m) => m.id === medId)?.name ?? KIND_LABEL[kind])
        : bottle
          ? bottle.given === null
            ? KIND_LABEL[kind]
            : `${KIND_LABEL[kind]} · ${bottleAmountText(bottle)}`
          : tummy
            ? `${KIND_LABEL[kind]} · ${minutesText(tummy.minutes)}`
            : pump && pumpAmountText(pump)
              ? `${KIND_LABEL[kind]} · ${pumpAmountText(pump)}`
              : KIND_LABEL[kind];
    const me = engine.getConfig()?.me ?? '?';
    // (feedback #4) a sleep's detail is who marked its wake-up: closing an open sleep here names this parent when it is the other
    // one; any other edit of a sleep leaves the detail out, so the server keeps what it has (also a server or phone a version behind)
    const sleepEdit = type === 'sleep' && event?.type === 'sleep';
    const sleepDetail = sleepEdit && !event!.end && end ? { detail: wokeDetail(event!.user, me) } : {};
    const res =
      mode === 'add'
        ? engine.dispatch({ action: 'log', id: uid(), type, detail, start, ...(end ? { end } : {}), user: me, source: 'app', note })
        : engine.dispatch({ action: 'update', id: event!.id, patch: sleepEdit ? { type, ...sleepDetail, start, end, note } : { type, detail, start, end, note } });
    if (!res.ok) return setError(errorText(res.error, res.detail));
    count(mode === 'add' ? 'form.add' : 'form.edit');
    if (mode === 'add') showToast({ text: `נוסף: ${label} ${timeOf(start || end)}` }, FORM_TOAST_MS);
    // (owner) an edit made by mistake: "ביטול" puts back exactly what was there before it
    else showToast({ text: 'השינויים נשמרו', undo: () => takeBack(res.opId, event!.id, coreOf(event!)) }, FORM_TOAST_MS);
    onClose();
  };

  // The version before the last edit (kept in the sheet, so also later and from the other phone): one tap puts it back.
  const before = mode === 'edit' && event ? previousOf(event) : null;
  const restore = () => {
    if (!event || !before) return;
    const res = engine.dispatch({ action: 'update', id: event.id, patch: before });
    if (!res.ok) return setError(errorText(res.error, res.detail));
    count('form.restore');
    showToast({ text: 'הוחזר למה שהיה לפני העריכה', undo: () => takeBack(res.opId, event.id, coreOf(event)) }, FORM_TOAST_MS);
    onClose();
  };
  const describe = (c: EventCore): string => {
    if (c.type === 'sleep') return `${w.fellAsleep} ${c.start ? when(c.start.slice(0, 10), timeOf(c.start)) : 'לא ידוע'} · ${c.end ? `${w.wokeUp} ${when(c.end.slice(0, 10), timeOf(c.end))}` : w.stillAsleep}`;
    const name = c.type === 'medicine' ? (settings.medicines.find((m) => m.id === c.detail)?.name ?? KIND_LABEL.medicine) : eventLabel({ ...event!, ...c });
    return `${name} ${when(c.start.slice(0, 10), timeOf(c.start))}${c.note ? ` · ${c.note}` : ''}`;
  };

  return (
    <div class="sheet-backdrop" data-testid="event-form" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={mode === 'add' ? 'הוספה בדיעבד' : 'עריכת רישום'}>
        <h2>{mode === 'add' ? 'הוספה בדיעבד' : 'עריכת רישום'}</h2>

        <div class="catpick" role="radiogroup" aria-label="סוג">
          {cats.map((c) => (
            <button type="button" key={c.id} role="radio" aria-checked={c === cat} class={`cat t-${c.tone} ${c === cat ? 'on' : ''}`} data-testid={`cat-${c.id}`} onClick={() => pickCat(c)}>
              <span class="ico emo">
                <Emo s={catIcon(c).s} v={catIcon(c).v} />
              </span>
              <span class="cl">{c.label}</span>
            </button>
          ))}
        </div>
        {/* three in a row; pumping as its window: left and right, then both sides on a row of its own */}
        {cat && options.length > 1 && (
          <div class={`seg catopts t-${cat.tone} ${options.length === 3 && cat.id !== 'pump' ? 'n3' : ''}`} role="radiogroup" aria-label={cat.label} data-testid="cat-options">
            {options.map((v) => (
              <button type="button" key={v} role="radio" aria-checked={v === sel} class={v === sel ? 'on' : ''} data-testid={optionTestId(v)} onClick={() => setSel(v)}>
                {optionView(v)}
              </button>
            ))}
          </div>
        )}

        {bottleKindOf(kind) && (
          <>
            <label class="fl">כמות</label>
            {measureChoice({ measured, testId: 'form-measure', onChange: setMeasured })}
          </>
        )}

        {bottleKindOf(kind) && measured && (
          <>
            <label class="fl">הוכן</label>
            {amountStepper({ value: given, min: BOTTLE_STEP_ML, max: BOTTLE_MAX_ML, testId: 'given', label: 'הוכן', onChange: (g) => (setGiven(g), setLeft(Math.min(left, g))) })}
            <label class="fl">כמה נשאר בבקבוק?</label>
            {amountStepper({ value: Math.min(left, given), min: 0, max: given, testId: 'left', label: 'כמה נשאר בבקבוק?', onChange: setLeft })}
            <p class="calc" data-testid="eaten">
              נאכל: {given - Math.min(left, given)} מ״ל
            </p>
          </>
        )}

        {kind === 'tummy' && (
          <>
            <label class="fl">כמה זמן היה, בערך?</label>
            <div class="chips" role="radiogroup" aria-label="כמה זמן">
              {TUMMY_MINUTES.map((m) => (
                <button type="button" key={m} role="radio" aria-checked={m === mins} class={`chip ${m === mins ? 'on' : ''}`} data-testid={`form-tummy-${m}`} onClick={() => setMins(m)}>
                  {minutesText(m)}
                </button>
              ))}
            </div>
          </>
        )}

        {pumpSideOf(kind) && (
          <>
            <label class="fl" for="form-pump-ml">
              כמה נשאב, ובכמה זמן? (לא חובה)
            </label>
            <div class="mlfield form">
              <span class="mlpart">
                <input
                  id="form-pump-ml"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  placeholder="כמות"
                  aria-label="כמות במ״ל"
                  data-testid="form-pump-ml"
                  value={pumpMl}
                  onInput={(e) => setPumpMl((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
                />
                <span>מ״ל</span>
              </span>
              <span class="mlpart">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={3}
                  placeholder="משך"
                  aria-label="משך בדקות"
                  data-testid="form-pump-min"
                  value={pumpMin}
                  onInput={(e) => setPumpMin((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
                />
                <span>דק׳</span>
              </span>
            </div>
          </>
        )}

        {!isSleep && timeEditor('start', 'מתי')}

        {isSleep && (
          <>
            {/* the two moments of a sleep, each edited on its own; the one that was tapped opens first */}
            <div class="seg moments" role="tablist" aria-label="שינה">
              <button type="button" role="tab" class={moment === 'start' ? 'on' : ''} aria-selected={moment === 'start'} data-testid="moment-start" onClick={() => setMoment('start')}>
                <span>{w.fellAsleep}</span>
                <b data-testid="moment-start-value">{unknownStart ? 'לא ידוע' : when(sDate, sTime)}</b>
              </button>
              <button type="button" role="tab" class={moment === 'end' ? 'on' : ''} aria-selected={moment === 'end'} data-testid="moment-end" onClick={() => setMoment('end')}>
                <span>{w.wokeUp}</span>
                <b data-testid="moment-end-value">{stillAsleep ? w.stillAsleep : when(eDate, eTime)}</b>
              </button>
            </div>
            {moment === 'start' && (
              <>
                {event && !event.start && (
                  <label class="check">
                    <input type="checkbox" checked={unknownStart} onChange={(e) => setUnknownStart((e.target as HTMLInputElement).checked)} /> שעת ההירדמות לא ידועה
                  </label>
                )}
                {!unknownStart && timeEditor('start', `${w.fellAsleep} ב`)}
              </>
            )}
            {moment === 'end' && (
              <>
                <label class="check">
                  <input type="checkbox" data-testid="still-asleep" checked={stillAsleep} onChange={(e) => setStillAsleep((e.target as HTMLInputElement).checked)} /> {w.stillAsleep}
                </label>
                {!stillAsleep && timeEditor('end', `${w.wokeUp} ב`)}
              </>
            )}
          </>
        )}

        <label class="fl">הערה</label>
        <textarea data-testid="note" rows={2} maxLength={200} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />

        {before && (
          <div class="prevline" data-testid="prev-line">
            <span>
              לפני העריכה האחרונה: <bdi>{describe(before)}</bdi>
            </span>
            <button type="button" data-testid="restore-prev" onClick={restore}>
              החזרה
            </button>
          </div>
        )}

        {error && (
          <p class="err" role="alert" data-testid="form-error">
            {error}
          </p>
        )}

        <div class="actions">
          <button type="button" class="primary" data-testid="save" onClick={save}>
            {overlapOk ? 'לשמור בכל זאת' : 'שמירה'}
          </button>
          {/* always there and always active: leaves without changing anything (owner) */}
          <button type="button" data-testid="cancel" onClick={onClose}>
            ביטול
          </button>
          {mode === 'edit' && event && (
            <button
              type="button"
              class="danger"
              data-testid="delete"
              onClick={remove}
            >
              {delLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
