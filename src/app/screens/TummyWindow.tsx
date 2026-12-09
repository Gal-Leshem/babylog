import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { TUMMY_MINUTES, minutesText, tummyDay, tummyOf } from '../../shared/activity';
import { localDate } from '../../shared/tz';
import { logTummy } from '../actions';
import { KIND_ICON, lifeDay } from '../labels';
import { count, useEngine } from '../state';
import { AMOUNTS, BANDS, CHECKED, OWN_PACE, type Source, bandAt } from '../tummy-sources';
import { Emo } from '../Emo';

/** "3 פעמים · 7 דק׳" (under a minute adds no minutes; a day with none says so) */
export function tummyDayText(d: { times: number; minutes: number }): string {
  if (d.times === 0) return 'עוד לא היום';
  const times = d.times === 1 ? 'פעם אחת' : `${d.times} פעמים`;
  return d.minutes > 0 ? `${times} · ${d.minutes} דק׳` : times;
}

/**
 * (owner, F21) The parents' own goal as dots: one per time, filled as they go, and "+N" past it. No goal: no dots.
 * Nothing turns red or counts down: a day that ends below the goal shows nothing more.
 */
export function tummyDots(times: number, goal: number, popLast = false): JSX.Element | null {
  if (goal <= 0) return null;
  const done = Math.min(times, goal);
  return (
    <span class="tdots" data-testid="tummy-dots" data-done={done} aria-label={`${times} מתוך ${goal}`}>
      {/* (F26) one element a dot, so the one that just filled can pop */}
      {Array.from({ length: done }, (_, i) => (
        <i key={i} class={popLast && i === done - 1 ? 'pop' : undefined}>
          ●
        </i>
      ))}
      <span class="off">{'●'.repeat(goal - done)}</span>
      {times > goal && <span class="more">+{times - goal}</span>}
    </span>
  );
}

export const sourceLink = (s: Source, testId?: string) => (
  <a class="src" href={s.url} target="_blank" rel="noopener noreferrer" data-testid={testId}>
    {s.who}
    {s.translated ? ' (בתרגום שלנו)' : ''} · <bdi>{s.what}</bdi> · {s.date} ↗
  </a>
);

/** (owner, F21) What the sources say: the age band (any band can be browsed), the amounts for tummy time, links and dates. */
export function TummySources({ onClose }: { onClose: () => void }) {
  const { settings } = useEngine();
  const day = lifeDay(settings.babyBirth, localDate(Date.now()));
  const ageDays = day === null ? null : day - 1;
  const own = bandAt(ageDays);
  const [i, setI] = useState(own);
  const b = BANDS[i]!;
  return (
    <div class="sheet-backdrop" data-testid="tummy-sources" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet tsrc" role="dialog" aria-modal="true" aria-label="מה אומרים המקורות">
        <h2>זמן בטן: מה אומרים המקורות</h2>
        <p class="muted pace">
          ״{OWN_PACE.quote}״ {OWN_PACE.source.who}
        </p>
        <div class="band" data-testid="tummy-band" data-band={i}>
          <div class="bnav">
            <button type="button" class="chip" data-testid="band-younger" aria-label="גיל צעיר יותר" disabled={i === 0} onClick={() => setI(i - 1)}>
              ›
            </button>
            <b data-testid="band-title">רעיונות {b.title}</b>
            <button type="button" class="chip" data-testid="band-older" aria-label="גיל מבוגר יותר" disabled={i === BANDS.length - 1} onClick={() => setI(i + 1)}>
              ‹
            </button>
          </div>
          {b.quotes.map((q) => (
            <p key={q} class="tq">
              ״{q}״
            </p>
          ))}
          {sourceLink(b.source, 'band-source')}
          {ageDays !== null && i === own && <p class="muted small">נפתח לפי הגיל. אפשר לדפדף לכל גיל.</p>}
        </div>
        <h3>כמה זמן?</h3>
        {AMOUNTS.map((a) => (
          <div key={a.source.url}>
            <p class="tq">״{a.quote}״</p>
            {sourceLink(a.source)}
          </div>
        ))}
        <p class="muted small">
          המידע מובא כפי שפורסם ואינו ייעוץ רפואי. אם משהו מדאיג, טיפת חלב או רופא/ת הילדים יכולים לעזור. המקורות נבדקו: {CHECKED}.
        </p>
        <div class="actions">
          <button type="button" data-testid="tummy-sources-close" onClick={onClose}>
            סגירה
          </button>
        </div>
      </div>
    </div>
  );
}

/** (owner, F21) The tummy time window: today so far, and one tap on about how long it was logs it now (no timer). */
export function TummyWindow({ onClose }: { onClose: () => void }) {
  const { events, settings } = useEngine();
  const [sources, setSources] = useState(false);
  if (sources) return <TummySources onClose={() => setSources(false)} />;
  const d = tummyDay(events, localDate(Date.now()));
  const { goal } = tummyOf(settings);
  return (
    <div class="sheet-backdrop" data-testid="tummy-window" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="זמן בטן">
        <h2 class="th">
          <span class="emo"><Emo s={KIND_ICON.tummy} /></span> זמן בטן
        </h2>
        <p class="tday" data-testid="tummy-today">
          היום: {tummyDayText(d)} {tummyDots(d.times, goal)}
        </p>
        <label class="fl">כמה זמן היה, בערך?</label>
        <div class="chips tmin">
          {TUMMY_MINUTES.map((m) => (
            <button
              type="button"
              key={m}
              class="chip"
              data-testid={`tummy-${m}`}
              onClick={() => {
                onClose();
                logTummy(m);
              }}
            >
              {minutesText(m)}
            </button>
          ))}
        </div>
        <p class="muted">לחיצה אחת רושמת לשעה הזאת. אפשר לתקן ברשימה.</p>
        <button type="button" class="link tlink" data-testid="tummy-sources-open" onClick={() => (count('tummy.sources'), setSources(true))}>
          מה זה זמן בטן? מה אומרים המקורות
        </button>
        <div class="actions">
          <button type="button" data-testid="tummy-close" onClick={onClose}>
            סגירה
          </button>
        </div>
      </div>
    </div>
  );
}
