import { useEffect, useState } from 'preact/hooks';
import { ConsentSheet } from './Consent';
import { CONTROLLER } from '../privacyDoc';
import { consentOn } from '../flags';
import { NetworkError, callApi } from '../api';
import { engine, useEngine } from '../state';
import { babyCalled, babyWords } from '../words';
import { eventLabel } from '../labels';
import { untilText } from './People';
import { localDate, parseLocal } from '../../shared/tz';
import { SITTER_EDIT_HOURS, currentName } from '../../shared/people';
import type { BabyEvent } from '../../shared/types';
import type { Config } from '../config';

/**
 * (F29 stage 2, owner 12 Dec 2026) The babysitter's own screens: opening the link (it works on one phone), the welcome, and
 * "הגישה הסתיימה" (24 hours after the link was made, or revoked). Wording approved in `docs/F29_SPEC.md` 6.4.
 */

/** When a babysitter's access ends (epoch ms); NaN for anyone else. */
export const sitterEnds = (cfg: Config | null): number => (cfg?.role === 'sitter' && cfg.ends ? parseLocal(cfg.ends) : NaN);

/** "עוד 23 שעות" / "עוד שעה" / "עוד פחות משעה" */
export function hoursLeftText(ends: number, now: number): string {
  const h = Math.floor((ends - now) / 3_600_000);
  return h >= 2 ? `עוד ${h} שעות` : h === 1 ? 'עוד שעה' : 'עוד פחות משעה';
}

/** (owner, 12 Dec) a babysitter edits or deletes only its own entries, up to 6 hours after they were logged */
export function sitterMayEdit(e: Pick<BabyEvent, 'user' | 'created'>, me: string, renamed: Readonly<Record<string, string>> | undefined, now: number): boolean {
  const at = parseLocal(e.created);
  return currentName(e.user, renamed) === me && !Number.isNaN(at) && now - at <= SITTER_EDIT_HOURS * 3_600_000;
}
export const SITTER_EDIT_TEXT = 'אפשר לערוך רק רישומים שלך, עד 6 שעות אחרי שנרשמו';

/** The part of a link a babysitter's phone remembers (enough to know the same link, useless to join with). */
export const linkMark = (secret: string): string => secret.slice(0, 12);

const JOIN_KEY = 'bl.join.v1';
/**
 * (review) A random value of this phone's, sent with the link and kept until the join succeeds: if the server's answer was
 * lost, asking again (the retry button, or the link opened again) gets this phone its key, while another phone is refused.
 */
function joinNonce(secret: string): string {
  try {
    const kept = JSON.parse(localStorage.getItem(JOIN_KEY) ?? 'null') as { s?: string; n?: string } | null;
    if (kept?.s === linkMark(secret) && kept.n) return kept.n;
    const n = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(JOIN_KEY, JSON.stringify({ s: linkMark(secret), n }));
    return n;
  } catch {
    return '';
  }
}

/** The link was opened: this phone asks the server for its own key, then the welcome. */
export function SitterJoin({ link, onJoined }: { link: { url: string; secret: string }; onJoined: () => void }) {
  const [error, setError] = useState<{ title: string; text: string; retry: boolean } | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    callApi({ url: link.url, key: '' }, { action: 'join', secret: link.secret, nonce: joinNonce(link.secret) }).then(
      (res) => {
        if (!live) return;
        if (res.ok) {
          try {
            localStorage.removeItem(JOIN_KEY);
          } catch {
            /* nothing kept */
          }
          // (review) a phone that was a babysitter before starts clean: what it never sent was not saved (its "access ended"
          // screen said so) and must not go out now under this link's name
          if (engine.getConfig()) engine.reset();
          engine.configure({ url: link.url, key: res.token!, me: res.name!, role: 'sitter', link: linkMark(link.secret), ...(res.ends ? { ends: res.ends } : {}) }, res.settings);
          void engine.refresh();
          onJoined();
        } else if (res.error === 'link_used') setError({ title: 'הקישור כבר נפתח', text: 'הקישור כבר נפתח במכשיר אחר. כדי לקבל גישה, צריך לבקש מההורים קישור חדש.', retry: false });
        else if (res.error === 'invite_invalid') setError({ title: 'הקישור כבר לא בתוקף', text: 'כדי לקבל גישה, צריך לבקש מההורים קישור חדש.', retry: false });
        else setError({ title: 'הקישור לא נפתח', text: 'השרת לא קיבל את הקישור. אפשר לנסות שוב בעוד רגע.', retry: true });
      },
      (e: unknown) =>
        live &&
        setError(
          e instanceof NetworkError
            ? { title: 'אין חיבור', text: 'אין תגובה מהשרת. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.', retry: true }
            : { title: 'הקישור לא נפתח', text: 'אפשר לנסות שוב בעוד רגע.', retry: true },
        ),
    );
    return () => {
      live = false;
    };
  }, [n]);
  return (
    <main class="install sitter" data-testid="sitter-join">
      {!error ? (
        <p class="muted" data-testid="sitter-joining">
          מתחבר…
        </p>
      ) : (
        <>
          <h1>{error.title}</h1>
          <p data-testid="sitter-join-error">{error.text}</p>
          {error.retry && (
            <button type="button" class="primary" data-testid="sitter-retry" onClick={() => setN((v) => v + 1)}>
              ניסיון חוזר
            </button>
          )}
        </>
      )}
    </main>
  );
}

/** (owner, 12 Dec) What the babysitter sees first: who invited, under which name it logs, until when. */
export function SitterWelcome({ onStart }: { onStart: () => void }) {
  const st = useEngine();
  const [sheet, setSheet] = useState(false);
  const cfg = engine.getConfig();
  const now = Date.now();
  const ends = sitterEnds(cfg);
  const baby = babyCalled(st.settings.babyName, st.settings.babySex);
  return (
    <main class="install sitter" data-testid="sitter-welcome">
      <h1>
        ברוכים הבאים ליומן של <bdi>{baby}</bdi>
      </h1>
      <p>
        ההורים של <bdi>{baby}</bdi> הזמינו אותך לתעד את השגרה {babyWords(st.settings.babySex).his}: שינה, האכלות, החלפות חיתול ועוד.
      </p>
      <p>
        כל רישום נשמר בשם <bdi>{cfg?.me}</bdi>, וההורים רואים אותו מיד.
      </p>
      {cfg?.ends && (
        <p class="pill-line" data-testid="sitter-until">
          הגישה בתוקף עד {untilText(cfg.ends, localDate(now))} ({hoursLeftText(ends, now)})
        </p>
      )}
      <p class="muted">אין צורך להתקין שום דבר. כדי לחזור לכאן, פותחים שוב את אותו הקישור במכשיר הזה.</p>
      {/* (consent, owner 17 Dec) a babysitter: a short notice and "התחלה", no boxes; nothing of it is counted */}
      {consentOn() && <p class="muted" data-testid="sitter-privacy">
        השם שלך והרישומים נשמרים ביומן של המשפחה, בגיליון Google בחשבון של {CONTROLLER}, גם בשרתים מחוץ לישראל.{' '}
        <button type="button" class="linklike" data-testid="sitter-privacy-open" onClick={() => setSheet(true)}>
          פרטיות ותנאים
        </button>
      </p>}
      {sheet && <ConsentSheet show="sum" close={() => setSheet(false)} />}
      <button type="button" class="primary" data-testid="sitter-start" onClick={onStart}>
        התחלה
      </button>
    </main>
  );
}

/** Access over: until when it was, what was not saved (it is lost), and how to get a new one. */
export function SitterEnded() {
  const st = useEngine();
  const cfg = engine.getConfig();
  const now = Date.now();
  const ends = sitterEnds(cfg);
  const baby = babyCalled(st.settings.babyName, st.settings.babySex);
  const lost = engine.unsent();
  const meds = st.settings.medicines;
  const list = lost.map((e) => `${eventLabel(e as BabyEvent, meds)} ב-${e.start.slice(11)}`).join(', ');
  return (
    <main class="install sitter" data-testid="sitter-ended">
      <h1>הגישה הסתיימה</h1>
      {now < ends ? (
        <p>
          ההורים ביטלו את הגישה ליומן של <bdi>{baby}</bdi>.
        </p>
      ) : (
        <p>
          הגישה ליומן של <bdi>{baby}</bdi> הייתה בתוקף עד {cfg?.ends ? untilText(cfg.ends, localDate(now)) : ''}.
        </p>
      )}
      {lost.length > 0 && (
        <p data-testid="sitter-lost">
          {lost.length === 1 ? `רישום אחד לא נשלח בזמן ולכן לא נשמר: ${list}. כדאי לספר עליו להורים.` : `${lost.length} רישומים לא נשלחו בזמן ולכן לא נשמרו: ${list}. כדאי לספר עליהם להורים.`}
        </p>
      )}
      <p class="muted">כדי לקבל גישה חדשה, צריך לבקש מההורים קישור חדש.</p>
    </main>
  );
}
