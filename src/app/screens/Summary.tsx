import { useEffect, useState } from 'preact/hooks';
import { bottleKindsOn, feedingOf } from '../../shared/bottle';
import { type DailySummary, dailySummary } from '../../shared/domain';
import { type Medicine, dosesOf } from '../../shared/medicines';
import { addDays, localDate } from '../../shared/tz';
import type { BabyEvent } from '../../shared/types';
import { tummyDay, tummyOf } from '../../shared/activity';
import { pumpDay, pumpOn } from '../../shared/pump';
import { KIND_ICON, KIND_LABEL, ageText, dayName, hm, lifeDay, mlWithUnmeasured } from '../labels';
import { babyCalled, babyWords } from '../words';
import { count, engine, setSummaryView, useEngine, useNow, usePrefs } from '../state';
import { DayNav } from './DayNav';
import { Insights } from './Insights';
import { Visit } from './Visit';
import { Week } from './Week';
import { Emo } from '../Emo';
import type { IconVariant } from '../icons';

type Row = [label: string, value: (s: DailySummary) => string];

/**
 * (owner, F18) The feeding rows: nursing only keeps "הנקות (האכלות)"; with bottles the feedings (all), the nursings (only when
 * the family nurses), the bottles and the ml eaten from them. Left / right only with nursing.
 */
function feedRows(nursing: boolean, bottles: boolean): Row[] {
  const gap: Row = ['רווח רגיל בין האכלות', (s) => (s.feeds.gapMin === null ? '—' : hm(s.feeds.gapMin))];
  const sides: Row = ['שמאל / ימין', (s) => `${s.feeds.left} / ${s.feeds.right}`];
  if (!bottles) return [['הנקות (האכלות)', (s) => String(s.feeds.count)], gap, sides];
  return [
    ['האכלות', (s) => String(s.feeds.count)],
    ...(nursing ? [['הנקות', (s: DailySummary) => String(s.feeds.nursing)] as Row] : []),
    ['בקבוקים', (s) => String(s.feeds.bottles)],
    // (owner, F22) a day with bottles not measured says so beside the ml: "180 (ועוד 2 ללא מדידה)"
    ['מ״ל בבקבוקים', (s) => (s.feeds.bottles ? mlWithUnmeasured(s.feeds.bottleMl, s.feeds.bottlesUnmeasured, s.feeds.bottles) : '—')],
    gap,
    ...(nursing ? [sides] : []),
  ];
}

const DIAPER_ROWS: Row[] = [
  // "פיפי + קקי" is one pee AND one poop (owner), as in "תובנות": no row of its own
  [KIND_LABEL.wet, (s) => String(s.diapers.wet + s.diapers.both)],
  [KIND_LABEL.poop, (s) => String(s.diapers.poop + s.diapers.both)],
];
const SLEEP_ROWS: Row[] = [
  ['שינה סה״כ', (s) => (s.sleep.totalMin ? hm(s.sleep.totalMin) : '—')],
  ['הרצף הארוך ביותר', (s) => (s.sleep.longestMin ? hm(s.sleep.longestMin) : '—')],
];

/** (owner, F24 stage 2) the table in cards by subject: a heading row with the subject's icon in its colour (by day only) */
function groupHead(tone: string, icon: string, title: string, v?: IconVariant) {
  return (
    <tr class="shead" data-testid={`sum-group-${tone}`}>
      <th colSpan={3} scope="rowgroup">
        <span class="sc ico"><Emo s={icon} v={v} /></span>
        {title}
      </th>
    </tr>
  );
}

/** A medicine's day: once a day says given or not; other schedules count the doses. */
function medValue(m: Medicine, events: readonly BabyEvent[], date: string): string {
  const n = dosesOf(m, events).filter((e) => e.start.slice(0, 10) === date).length;
  return m.schedule === 'daily' ? (n ? 'ניתן' : 'לא ניתן') : String(n);
}

/** The summary tab: the day table ("סיכום") or the pattern insights ("תובנות"); the choice is remembered on the device. */
export function Summary() {
  const view = usePrefs().summaryView;
  const { settings } = useEngine();
  const now = useNow(60_000);
  // (owner) the baby's age, once the date of birth is set in Settings
  const age = ageText(settings.babyBirth, localDate(now));
  const day = lifeDay(settings.babyBirth, localDate(now));
  const w = babyWords(settings.babySex);
  useEffect(() => count(view === 'insights' ? 'summary.insights' : view === 'visit' ? 'summary.visit' : 'summary.table'), [view]); // (owner, F15)
  return (
    <section class="page" data-testid="summary">
      <div class="seg" role="tablist">
        <button type="button" role="tab" class={view === 'day' ? 'on' : ''} aria-selected={view === 'day'} data-testid="view-day" onClick={() => setSummaryView('day')}>
          סיכום
        </button>
        <button type="button" role="tab" class={view === 'insights' ? 'on' : ''} aria-selected={view === 'insights'} data-testid="view-insights" onClick={() => setSummaryView('insights')}>
          תובנות
        </button>
        {/* (owner, F17) the third part: the questions and the report for the visit; (feedback #15, owner 7 Dec) "ביקור רופא" */}
        <button type="button" role="tab" class={view === 'visit' ? 'on' : ''} aria-selected={view === 'visit'} data-testid="view-visit" onClick={() => setSummaryView('visit')}>
          ביקור רופא
        </button>
      </div>
      {age && (
        // (owner, F19) a warmer age line: "🌱 <name> בת חודשיים ו-5 ימים" and under it "היום ה-67 שלה בעולם"
        <p class="sage" data-testid="summary-age">
          <b>
            <span class="ico"><Emo s="🌱" /></span> <bdi>{babyCalled(settings.babyName, settings.babySex)}</bdi>
            {day === 1 ? '' : ` ${w.aged} ${age}`}
          </b>
          <span class="t" data-testid="summary-day">
            {day === 1 ? `היום הראשון ${w.his} בעולם` : `היום ה-${day} ${w.his} בעולם`}
          </span>
        </p>
      )}
      {view === 'insights' ? (
        <Insights />
      ) : view === 'visit' ? (
        <Visit />
      ) : (
        <>
          <DaySummary />
          {/* (owner) the week at a glance is a dashboard, not an insight: under the day table */}
          <Week />
        </>
      )}
    </section>
  );
}

function DaySummary() {
  const { events, settings } = useEngine();
  const now = useNow(60_000);
  const today = localDate(now);
  const [date, setDate] = useState(today);

  useEffect(() => {
    const from = addDays(date, -1);
    if (from < engine.defaultRange().from) void engine.ensureRange(from, date);
  }, [date]);

  const prev = addDays(date, -1);
  const a = dailySummary(events, date, now, settings.mergeWindowMin);
  const b = dailySummary(events, prev, now, settings.mergeWindowMin);
  // the rows follow the family's feeding settings, and the two days shown (a bottle given before they were turned off)
  const feeding = feedingOf(settings);
  const withBottles = bottleKindsOn(feeding).length > 0 || a.feeds.bottles + b.feeds.bottles > 0;
  const withNursing = feeding.breast || a.feeds.nursing + b.feeds.nursing > 0;
  const row = ([label, value]: Row) => (
    <tr key={label} data-testid={`sum-${label}`}>
      <th scope="row">{label}</th>
      <td>{value(a)}</td>
      <td class="dim">{value(b)}</td>
    </tr>
  );
  // a row per medicine that is active, or was given on one of the two days (an archived one keeps its history here)
  const ta = tummyDay(events, date);
  const tb = tummyDay(events, prev);
  const withTummy = tummyOf(settings).on || ta.times + tb.times > 0;
  // (owner, F30) pumps a day, and the ml of those with an amount; while pumping is on, or when one of the two days holds some
  const pa = pumpDay(events, date);
  const pb = pumpDay(events, prev);
  const withPump = pumpOn(settings) || pa.times + pb.times > 0;
  const meds = settings.medicines.filter((m) => m.status === 'active' || dosesOf(m, events).some((e) => [date, prev].includes(e.start.slice(0, 10))));

  return (
    <div data-testid="day-summary">
      <DayNav date={date} today={today} onChange={setDate} />
      <table class="sum">
        <thead>
          <tr>
            <th />
            <th data-testid="sum-col-a">{dayName(date, today)}</th>
            <th data-testid="sum-col-b">{dayName(prev, today)}</th>
          </tr>
        </thead>
        <tbody class="t-feed">
          {groupHead('feed', '🍼', 'האכלה')}
          {feedRows(withNursing, withBottles).map(row)}
          {withPump && (
            <tr data-testid="sum-pump">
              <th scope="row">
                <span class="emo">
                  <Emo s={KIND_ICON.pump_left} />
                </span>{' '}
                שאיבה
              </th>
              <td>{pumpCell(pa)}</td>
              <td class="dim">{pumpCell(pb)}</td>
            </tr>
          )}
        </tbody>
        <tbody class="t-wet">
          {groupHead('wet', '💧', 'חיתולים')}
          {DIAPER_ROWS.map(row)}
        </tbody>
        <tbody class="t-sleep">
          {groupHead('sleep', '🌙', 'שינה')}
          {SLEEP_ROWS.map(row)}
        </tbody>
        {(meds.length > 0 || withTummy) && (
          <tbody class="t-meds">
            {groupHead('meds', '💊', meds.length === 0 ? 'פעילות' : withTummy ? 'תוספים, תרופות ופעילויות' : 'תוספים ותרופות', 'supplements')}
          {meds.map((m) => (
            <tr key={m.id} data-testid={`sum-${m.name}`}>
              <th scope="row">
                <span class="emo"><Emo s={m.icon} /></span> <bdi>{m.name}</bdi>
              </th>
              <td>{medValue(m, events, date)}</td>
              <td class="dim">{medValue(m, events, prev)}</td>
            </tr>
          ))}
          {/* (owner, F21) tummy time while the family has it on, or when one of the two days holds some */}
          {withTummy && (
            <tr data-testid="sum-tummy">
              <th scope="row">
                <span class="emo"><Emo s={KIND_ICON.tummy} /></span> {KIND_LABEL.tummy}
              </th>
              <td>{tummyCell(ta)}</td>
              <td class="dim">{tummyCell(tb)}</td>
            </tr>
          )}
          </tbody>
        )}
      </table>
      <p class="muted">
        שינה שחוצה חצות מתחלקת בין שני הימים. {withBottles ? (withNursing ? 'הנקות ובקבוקים' : 'בקבוקים') : 'הנקות'} בהפרש של עד {settings.mergeWindowMin} דקות {withBottles ? 'נספרים' : 'נספרות'} כהאכלה אחת. {KIND_LABEL.both} נספר גם כפיפי וגם כקקי.
      </p>
    </div>
  );
}

/** (F30) times, and under them the ml of the pumps that have an amount (nothing more: no target, no comparison) */
function pumpCell(d: { times: number; ml: number; measured: number }) {
  if (d.times === 0) return '0';
  return (
    <>
      {d.times === 1 ? 'פעם אחת' : `${d.times} פעמים`}
      {d.measured > 0 && <div class="sub">{d.ml} מ״ל</div>}
    </>
  );
}

/** (F21) times, and the minutes under them ("0" on a day with none) */
function tummyCell(d: { times: number; minutes: number }) {
  if (d.times === 0) return '0';
  return (
    <>
      {d.times === 1 ? 'פעם אחת' : `${d.times} פעמים`}
      <div class="sub">{d.minutes} דק׳</div>
    </>
  );
}
