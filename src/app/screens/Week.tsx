import type { JSX } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { bottleKindsOn, feedingOf } from '../../shared/bottle';
import { dailySummary } from '../../shared/domain';
import { type TimelineRow, insightWindow, timeline } from '../../shared/insights';
import { addDays, localDate } from '../../shared/tz';
import { type Layer, layersOn, toggleLayer } from '../config';
import { count, engine, setTimelineLayers, useEngine, useNow, usePrefs } from '../state';
import { Emo } from '../Emo';

/**
 * The last week at a glance, under the day table in "סיכום" (owner: a dashboard, not an insight): a timeline row per day from
 * 06:00 to 06:00 and the daily counts (the 7 full days and today so far). Moved here unchanged from "תובנות".
 */
const shortDate = (d: string) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;

const WEEKDAY_LETTER = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const weekdayOf = (d: string) => WEEKDAY_LETTER[new Date(`${d}T12:00:00Z`).getUTCDay()]!;
/** pee: ring, poop: filled dot, pee + poop: ring with a dot inside */
const DOT_CLASS = { pee: 'w', poop: 'p', both: 'b' } as const;
const pct = (f: number) => `${(f * 100).toFixed(2)}%`;
/** A bar in two parts (per day: [first, second]) with their names for the key under the card. */
interface Split {
  parts: [number, number][];
  names: [string, string];
}

/** One day from 06:00 to 06:00; time runs right to left like the text. */
function timelineRow(r: TimelineRow, today: string, on: readonly Layer[]): JSX.Element {
  const label = r.date === today ? 'היום' : r.date === addDays(today, -1) ? 'אתמול' : `${weekdayOf(r.date)} ${shortDate(r.date)}`;
  return (
    <div class="tl-row" key={r.date} data-testid="tl-row">
      <span class="tl-day">{label}</span>
      <div class="rib">
        {r.until < 1 && <div class="rest" style={{ right: pct(r.until), width: pct(1 - r.until) }} />}
        {/* (owner, feedback #3) midnight: where the daily counts below and the day table start a new day */}
        <div class="mid" data-testid="tl-midnight" style={{ right: pct(r.midnight) }} />
        {on.includes('sleep') && r.sleeps.map((s) => (
          <div key={`s${s.from}`} class="s" data-testid="tl-sleep" style={{ right: pct(s.from), width: pct(s.to - s.from) }} />
        ))}
        {on.includes('feed') && r.feeds.map((f) => (
          <div key={`f${f}`} class="f" data-testid="tl-feed" style={{ right: pct(f) }} />
        ))}
        {on.includes('diaper') && r.diapers.map((d) => (
          <div key={`d${d.at}`} class={`d ${DOT_CLASS[d.kind]}`} data-kind={d.kind} data-testid="tl-diaper" style={{ right: pct(d.at) }} />
        ))}
      </div>
    </div>
  );
}

/**
 * Small bars, oldest on the right (time runs right to left), with the number above and the weekday below: the seven full
 * days and then today so far (owner), set a little apart, labelled "היום" and drawn lighter (the day is not over).
 */
/** (owner, F24 stage 2) each count card in its family's colour by day */
const CARD_TONE: Record<string, string> = { feeds: 'feed', wet: 'wet', poop: 'poop', sleep: 'sleep', bottleMl: 'bottle', bottles: 'bottle' };

/** (owner, F24 stage 2) the timeline's layers: several on together; the last one on stays on */
const LAYER_BUTTONS: [Layer, string, string][] = [
  ['sleep', '🌙', 'שינה'],
  ['feed', '🍼', 'האכלה'],
  ['diaper', '💧', 'חיתולים'],
];

function countCard(id: string, title: string, days: string[], values: number[], today: string, wide = false, split?: Split): JSX.Element {
  const max = Math.max(1, ...values);
  return (
    <div class={`cnt ${wide ? 'wide' : ''} t-${CARD_TONE[id] ?? 'other'}`} data-testid={`cnt-${id}`} key={id}>
      <div class="ie">{title}</div>
      <div class="bars">
        {values.map((v, i) => (
          <div class={`bar ${days[i] === today ? 'today' : ''}`} key={days[i]}>
            <span class="bn">{v}</span>
            <div class="bt">
              {split ? (
                // (owner) two parts in one bar: the first kind on top, the second below; the number above is the total
                <div class="bv mx" style={{ height: `${Math.round((v / max) * 100)}%` }} data-testid="bar-split">
                  <i class="p1" style={{ flex: split.parts[i]![0] }} data-ml={split.parts[i]![0]} />
                  <i class="p2" style={{ flex: split.parts[i]![1] }} data-ml={split.parts[i]![1]} />
                </div>
              ) : (
                <div class="bv" style={{ height: `${Math.round((v / max) * 100)}%` }} />
              )}
            </div>
            <span class="bd">{days[i] === today ? 'היום' : weekdayOf(days[i]!)}</span>
          </div>
        ))}
      </div>
      {split && (
        <div class="mleg" data-testid={`cnt-${id}-key`}>
          <span>
            <i class="p1" /> {split.names[0]}
          </span>
          <span>
            <i class="p2" /> {split.names[1]}
          </span>
        </div>
      )}
    </div>
  );
}

export function Week() {
  const { events, settings } = useEngine();
  const now = useNow(60_000);
  // Recomputed only when the events change or a minute passes (the engine keeps `events` the same object while nothing changed).
  const { w, rows, countDays, sums } = useMemo(() => {
    const w = insightWindow(now);
    const rows = timeline(events, now, settings.mergeWindowMin);
    const days: string[] = [];
    for (let d = w.from; d <= w.to; d = addDays(d, 1)) days.push(d);
    // the 7 full days and then today so far
    const countDays = [...days, localDate(now)];
    const sums = countDays.map((d) => dailySummary(events, d, now, settings.mergeWindowMin));
    return { w, rows, countDays, sums };
  }, [events, now, settings.mergeWindowMin]);
  const today = localDate(now);
  // the family's bottle settings, or bottles given this week (before they were turned off)
  const withBottles = bottleKindsOn(feedingOf(settings)).length > 0 || sums.some((s) => s.feeds.bottles > 0);
  // (owner) formula and expressed milk both given this week: each bar in two parts, with a key
  const bothKinds = sums.some((s) => s.feeds.bottleMlByKind.formula > 0) && sums.some((s) => s.feeds.bottleMlByKind.expressed > 0);
  const measuredWeek = sums.some((s) => s.feeds.bottleMl > 0);
  const unmeasuredWeek = sums.some((s) => s.feeds.bottlesUnmeasured > 0);
  const layers = layersOn(usePrefs().timelineLayers);
  const tlRef = useRef<HTMLDivElement>(null);
  const barsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const from = addDays(w.from, -1);
    if (from < engine.defaultRange().from) void engine.ensureRange(from, w.to);
  }, [w.from]);

  // (owner, F15) whether the parent scrolled down to the timeline / the daily counts (once per visit to this view)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const seen = new Set<Element>();
    const io = new IntersectionObserver(
      (list) => {
        for (const e of list) {
          if (!e.isIntersecting || seen.has(e.target)) continue;
          seen.add(e.target);
          count(e.target === tlRef.current ? 'summary.timeline' : 'summary.bars');
          io.unobserve(e.target);
        }
      },
      { threshold: 0.6 },
    );
    for (const el of [tlRef.current, barsRef.current]) if (el) io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div class="week" data-testid="week">
      <h3>ציר זמן</h3>
      <p class="muted wk-sub" data-testid="tl-note">
        כל שורה: מ-06:00 עד 06:00 למחרת, כדי שכל לילה יופיע שלם. הקו הדק הוא חצות.
      </p>
      <div class="tlcard">
        <div class="seg layers" role="group" aria-label="מה מוצג בציר הזמן">
          {LAYER_BUTTONS.map(([id, icon, name]) => {
            const isOn = layers.includes(id);
            return (
              <button type="button" key={id} class={isOn ? 'on' : ''} aria-pressed={isOn} data-testid={`layer-${id}`} onClick={() => setTimelineLayers(toggleLayer(layers, id))}>
                <span class="emo"><Emo s={icon} /></span> {name}
              </button>
            );
          })}
        </div>
        <div class="tl-axis" aria-hidden="true">
          {['06', '12', '18', '24', '06'].map((h, i) => (
            <span key={i} style={{ right: pct(i / 4) }}>
              {h}
            </span>
          ))}
        </div>
        <div data-testid="timeline" ref={tlRef}>{rows.map((row) => timelineRow(row, today, layers))}</div>
        {/* the key: only the layers that are on */}
        <div class="tl-legend" data-testid="tl-legend">
          {layers.includes('sleep') && (
            <span>
              <i class="s" /> שינה
            </span>
          )}
          {layers.includes('feed') && (
            <span>
              <i class="f" /> האכלה
            </span>
          )}
          {layers.includes('diaper') && (
            <>
              <span>
                <i class="d w" /> פיפי
              </span>
              <span>
                <i class="d p" /> קקי
              </span>
              <span>
                <i class="d b" /> פיפי + קקי
              </span>
            </>
          )}
        </div>
      </div>

      <h3>ספירות יומיות</h3>
      <p class="muted wk-sub" data-testid="cnt-note">
        לפי יממה, מחצות עד חצות, כמו בטבלה של הסיכום.
      </p>
      <div class="cnts" ref={barsRef}>
        {countCard('feeds', 'האכלות', countDays, sums.map((s) => s.feeds.count), today)}
        {countCard('wet', 'פיפי (כולל פיפי + קקי)', countDays, sums.map((s) => s.diapers.wet + s.diapers.both), today)}
        {countCard('poop', 'קקי (כולל פיפי + קקי)', countDays, sums.map((s) => s.diapers.poop + s.diapers.both), today)}
        {countCard('sleep', 'שינה (שעות)', countDays, sums.map((s) => Math.round(s.sleep.totalMin / 60)), today)}
        {/* (owner, F18) with bottles: the ml eaten from them per day (a count of bottles is not needed); three-digit numbers:
            the whole width, so each fits over its bar; last, so the small cards pair up */}
        {/* (owner, F22) ml from measured bottles only, and the title says so when some were not measured; nothing measured
            this week: the count of bottles instead */}
        {withBottles &&
          (measuredWeek || !unmeasuredWeek
            ? countCard('bottleMl', unmeasuredWeek ? 'מ״ל בבקבוקים (רק מה שנמדד)' : 'מ״ל בבקבוקים', countDays, sums.map((s) => s.feeds.bottleMl), today, true, bothKinds ? { parts: sums.map((s) => [s.feeds.bottleMlByKind.formula, s.feeds.bottleMlByKind.expressed]), names: ['תמ״ל', 'חלב שאוב'] } : undefined)
            : countCard('bottles', 'בקבוקים', countDays, sums.map((s) => s.feeds.bottles), today, true))}
      </div>
      <p class="muted" data-testid="week-note">
        7 הימים המלאים האחרונים, מ-{shortDate(w.from)} עד {shortDate(w.to)}, והיום עד עכשיו בצד.
      </p>
    </div>
  );
}
