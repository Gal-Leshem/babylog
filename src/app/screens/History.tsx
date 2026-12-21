import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { byTimeDesc, eventTime } from '../../shared/domain';
import { formatLocal, localDate } from '../../shared/tz';
import type { BabyEvent } from '../../shared/types';
import { bottleKindsOn, feedingOf } from '../../shared/bottle';
import { tummyOf } from '../../shared/activity';
import { parsePump, pumpAmountText, pumpOn } from '../../shared/pump';
import { FILTERS, KIND_LABEL, type FilterId, dayName, eventIcon, eventLabel, eventTimeText, inFilter, isBackfilled, kindOf, kindVariant, sleepDurationText, toneOf, toggleFilter } from '../labels';
import { count, engine, setHistoryView, useEngine, useNow, usePrefs } from '../state';
import { DayNav } from './DayNav';
import { babyWords } from '../words';
import { Emo } from '../Emo';

const DAY_MS = 24 * 3_600_000;

/** One history row (a plain function, not a component). */
function historyRow(e: BabyEvent, settings: ReturnType<typeof useEngine>['settings'], onEdit: (e: BabyEvent) => void, edge: string) {
  return (
    <li key={e.id} class={edge || undefined}>
      <button type="button" class={`hrow t-${toneOf(kindOf(e))}`} data-testid="history-row" onClick={() => onEdit(e)}>
        <span class="ht">{eventTimeText(e)}</span>
        <span class="hi">
          <Emo s={eventIcon(e, settings.medicines)} v={kindVariant(kindOf(e))} />
        </span>
        <span class="hl">
          {e.type === 'pump' ? KIND_LABEL[kindOf(e)] : eventLabel(e, settings.medicines)}
          {/* (owner, F30, 6A) a pump's amount quieter, like a sleep's length */}
          {e.type === 'pump' && parsePump(e.detail) && pumpAmountText(parsePump(e.detail)!) && <small data-testid="history-pump-ml"> · {pumpAmountText(parsePump(e.detail)!)}</small>}
          {e.type === 'sleep' && sleepDurationText(e) && <small> · {sleepDurationText(e)}</small>}
          {e.type === 'sleep' && e.start && !e.end && <small> · {babyWords(settings.babySex).sleepingNow}</small>}
          {e.note && <small class="note"> · {e.note}</small>}
        </span>
        <span class="hm">
          {e.user}
          {e.source === 'siri' && (
            <>
              {' '}
              <span class="emo">
                <Emo s="🎙" />
              </span>
            </>
          )}
          {isBackfilled(e) ? ' · בדיעבד' : ''}
          {e.edited ? ' · נערך' : ''}
        </span>
      </button>
    </li>
  );
}

/**
 * History: one day at a time (day navigation), or (owner) the last 24 hours across midnight, with a line where the day
 * changes. The choice is remembered on the device.
 */
export function History({ onEdit }: { onEdit: (e: BabyEvent) => void }) {
  const { events, settings } = useEngine();
  const now = useNow(60_000);
  const today = localDate(now);
  // (F29 stage 2, owner 12 Dec) a babysitter: the last 48 hours only (what its server sends), no "לפי יום"
  const sitter = engine.getConfig()?.role === 'sitter';
  const chosen = usePrefs().historyView;
  const view = sitter ? 'last24' : chosen;
  const span = sitter ? 2 * DAY_MS : DAY_MS;
  useEffect(() => count(view === 'last24' ? 'history.24h' : 'history.day'), [view]); // (owner, F15)
  const [date, setDate] = useState(today);
  const [on, setOn] = useState<FilterId[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (view !== 'day' || date >= engine.defaultRange().from) return;
    setLoading(true);
    void engine.ensureRange(date, date).finally(() => setLoading(false));
  }, [date, view]);

  const kind = (e: BabyEvent) => inFilter(on, e);
  const bottles = bottleKindsOn(feedingOf(settings)).length > 0;
  const inView = (e: BabyEvent) => {
    if (view === 'day') return localDate(eventTime(e)) === date;
    const t = eventTime(e);
    return t > now - span && t <= now + 60_000; // a minute ahead: a phone clock a little behind the other one
  };
  const rows = events.filter((e) => inView(e) && kind(e)).sort(byTimeDesc);
  const shown = FILTERS.filter((f) => (f.id !== 'activity' || tummyOf(settings).on || events.some((e) => e.type === 'activity')) && (f.id !== 'pump' || pumpOn(settings) || events.some((e) => e.type === 'pump')));
  // (owner, F24) do the chips fit one row? Measured from the chips themselves (the break does not change their widths)
  const chipsRef = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(false);
  useLayoutEffect(() => {
    const el = chipsRef.current;
    if (!el) return;
    const fit = () => {
      const cs = [...el.querySelectorAll<HTMLElement>('.chip')];
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const need = cs.reduce((w, c) => w + c.getBoundingClientRect().width, 0) + gap * (cs.length - 1);
      setSplit(need > el.clientWidth + 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown.length, bottles]);

  // the last 24 hours: a line with the day's name where the day changes
  const items: JSX.Element[] = [];
  let shownDay = '';
  // (owner, F24) each day's entries are one card by day: its first and last rows carry the card's corners
  const dayOf = (e: BabyEvent) => localDate(eventTime(e));
  rows.forEach((e, i) => {
    const d = dayOf(e);
    if (view === 'last24' && d !== shownDay) {
      items.push(
        <li key={`day-${d}`} class="hday" data-testid="history-day">
          {dayName(d, today)}
        </li>,
      );
      shownDay = d;
    }
    const edge = [i === 0 || dayOf(rows[i - 1]!) !== d ? 'gfirst' : '', i === rows.length - 1 || dayOf(rows[i + 1]!) !== d ? 'glast' : ''].filter(Boolean).join(' ');
    items.push(historyRow(e, settings, onEdit, edge));
  });

  return (
    <section class="page" data-testid="history">
      {sitter ? (
        <>
          <h2 class="hsitter" data-testid="history-sitter">
            48 השעות האחרונות
          </h2>
          <p class="muted hsince" data-testid="history-since">
            מ{dayName(localDate(now - span), today)} ב-{formatLocal(now - span).slice(11)} ועד עכשיו. אפשר לערוך ולמחוק רישומים שלך עד 6 שעות אחרי שנרשמו.
          </p>
        </>
      ) : (
      <div class="seg" role="tablist">
        <button type="button" role="tab" class={view === 'last24' ? 'on' : ''} aria-selected={view === 'last24'} data-testid="hview-last24" onClick={() => setHistoryView('last24')}>
          24 שעות אחרונות
        </button>
        <button type="button" role="tab" class={view === 'day' ? 'on' : ''} aria-selected={view === 'day'} data-testid="hview-day" onClick={() => setHistoryView('day')}>
          לפי יום
        </button>
      </div>
      )}
      {sitter ? null : view === 'day' ? (
        <DayNav date={date} today={today} onChange={setDate} />
      ) : (
        <p class="muted hsince" data-testid="history-since">
          מ{dayName(localDate(now - DAY_MS), today)} {formatLocal(now - DAY_MS).slice(11)} עד עכשיו
        </p>
      )}
      {/* (owner, F24) toggles, several kinds together; one row when they fit, else "הכל" on a row of its own and the kinds below */}
      <div class="chips small" role="group" aria-label="סינון" ref={chipsRef}>
        {shown.map((f, i) => {
          const isOn = f.id === 'all' ? on.length === 0 : on.includes(f.id);
          return [
            <button type="button" key={f.id} class={`chip ${isOn ? 'on' : ''}`} aria-pressed={isOn} data-testid={`filter-${f.id}`} onClick={() => (count('history.filter'), setOn((v) => toggleFilter(v, f.id)))}>
              {f.id === 'feed' && bottles ? 'האכלה' : f.label}
            </button>,
            i === 0 && split ? <span key="break" class="cbreak" data-testid="filter-break" /> : null,
          ];
        })}
      </div>
      {loading && <p class="muted">טוען…</p>}
      <ul class="list" data-testid="history-list">
        {items}
        {!loading && rows.length === 0 && <li class="empty">{view === 'day' ? 'אין רישומים ביום הזה' : sitter ? 'אין רישומים ב-48 השעות האחרונות' : 'אין רישומים ב-24 השעות האחרונות'}</li>}
      </ul>
    </section>
  );
}
