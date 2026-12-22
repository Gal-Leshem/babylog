import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { localHour } from '../shared/tz';
import { POLL_IDLE_MS } from './engine';
import type { BabyEvent } from '../shared/types';
import { EventForm, type Moment } from './screens/EventForm';
import { History } from './screens/History';
import { Home } from './screens/Home';
import { Install, storageBlocked } from './screens/Install';
import { ConsentAgain } from './screens/Consent';
import { agree, agreedNow, newConsentId, sendConsent } from './consent';
import { consentOn } from './flags';
import { storageWorks } from './storage';
import { startWidgetSync } from './widgetSync';
import { Settings, openSettingsCat, restoreSettingsCat } from './screens/Settings';
import { MedsWindow } from './screens/MedsWindow';
import { BottleWindow } from './screens/BottleWindow';
import { TummyWindow } from './screens/TummyWindow';
import { PumpMlWindow, PumpWindow } from './screens/PumpWindow';
import { Summary } from './screens/Summary';
import { isNight } from './theme';
import { rejectedText } from './labels';
import { type Nav, followTheme, takeNav } from './statusbar';
import { BOTTLE_TOAST_MS, DOUBLE_DONE_MS, EARLIER_MIN, TOAST_ML } from './actions';
import { type Toast, TOAST_DONE_MS, count, engine, usage, hideToast, holdToast, isToastGone, releaseToast, updateToast, useEngine, useNow, usePrefs, useToast } from './state';
import { Emo } from './Emo';
import { Guard } from './Guard';
import { babyCalled } from './words';
import { decodeSitterLink } from './config';
import { SITTER_EDIT_TEXT, SitterEnded, SitterJoin, SitterWelcome, linkMark, sitterEnds, sitterMayEdit } from './screens/Sitter';
import { showToast } from './state';

type Tab = 'home' | 'history' | 'summary' | 'settings';
const TABS: [Tab, string, string][] = [
  ['home', '🏠', 'בית'],
  ['history', '📋', 'היסטוריה'],
  ['summary', '📊', 'סיכום'],
  ['settings', '⚙️', 'הגדרות'],
];

function useTheme(nav: () => Nav): void {
  const prefs = usePrefs();
  const now = useNow(60_000);
  useEffect(() => {
    const systemDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
    const h = localHour(now);
    const night = isNight(prefs.nightMode, h, systemDark);
    document.documentElement.dataset.theme = night ? 'night' : 'day';
    document.documentElement.dataset.tint = prefs.nightTint;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#000000' : '#fbf7f3');
    followTheme(night ? 'night' : 'day', nav); // iPhone home-screen app: the status bar follows only after a reload
  }, [now, prefs.nightMode, prefs.nightTint]);
}

/** (F29, owner 12 Dec) A caregiver's device after the parents removed it: say so, and offer a new code (the install screen). */
function Disconnected() {
  const st = useEngine();
  return (
    <main class="install" data-testid="disconnected">
      <h1>המכשיר נותק</h1>
      <p>
        המכשיר הזה נותק מהיומן של <bdi>{babyCalled(st.settings.babyName, st.settings.babySex)}</bdi>. כדי להתחבר שוב, צריך לבקש מההורים קוד חדש.
      </p>
      <button type="button" class="primary" data-testid="disconnected-new-code" onClick={() => engine.reset()}>
        הזנת קוד חדש
      </button>
    </main>
  );
}

function Banner() {
  const st = useEngine();
  if (st.status === 'auth') {
    return (
      <div class="banner err" role="alert" data-testid="banner-auth">
        המכשיר הזה כבר לא מחובר ליומן. ב״הגדרות״ אפשר להתנתק ולהתחבר מחדש עם קוד חדש.
      </div>
    );
  }
  if (!storageWorks()) {
    return (
      <div class="banner err" role="alert" data-testid="banner-storage">
        {storageBlocked()}
      </div>
    );
  }
  if (st.lastError) {
    return (
      <div class="banner err" role="alert" data-testid="banner-rejected">
        {rejectedText(st.lastError)}
        <button type="button" onClick={() => engine.clearError()}>
          הבנתי
        </button>
      </div>
    );
  }
  return <SyncMark />;
}

const SLOW_MS = 8_000;
const STALE_MS = 2 * 60_000;
/** (owner) "מתעדכן…" also says when the data was last updated once that is older than this (after a quiet while: opening, a touch) */
const UPDATING_OLD_MS = 60_000;
const hhmm = (t: number) => new Date(t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });

/**
 * The quiet sync mark. (owner, feedback #19, 8 Dec) A small pill that floats under the status bar over the top edge of the first
 * card (never over text), so the screen starts right under the status bar and nothing moves when it comes and goes; it comes
 * in and goes out with a gentle motion (`motion.css`). At night it is dark (iOS tints the status bar from what is at the top).
 * A small turning dot while something is being sent or a check the screen waits for is on its way; words only when they help:
 * "מתעדכן…" on opening, the number waiting when sending takes long, and the reason when there is no connection (with the time
 * of the last update when old). (owner) After a quiet while (an opening, a touch on an app left open), "מתעדכן…" also says when
 * the data was last updated. (owner) While an app left untouched checks only every 30 s or more (`Engine.nextCheckIn`), the pill
 * says quietly how current the screen is, "עדכני לשעה HH:MM" (no dot), and "מתעדכן…" while one of those checks runs
 * (`slowCheck`); a touch brings back the usual pace and the pill goes.
 * It stays in the page when there is nothing to say (class `off`, hidden), keeping its last words, so it can fade out.
 */
function SyncMark() {
  const st = useEngine();
  useNow(30_000); // the slow pace begins with no event of its own: look again every 30 s (only the mark redraws)
  const [slow, setSlow] = useState(false);
  const last = useRef<{ text: string; dot: boolean; bad: boolean }>({ text: '', dot: true, bad: false });
  const sending = st.pending > 0;
  useEffect(() => {
    if (!sending) return setSlow(false);
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [sending]);

  const trouble = st.status === 'offline' || st.status === 'error';
  const lazy = !trouble && !sending && !st.checking && st.lastSync !== null && engine.nextCheckIn() > POLL_IDLE_MS;
  const on = trouble || sending || st.checking || lazy;
  const waiting = st.pending > 0 ? ` · ${st.pending} ממתינים לסנכרון` : '';
  let text = '';
  if (trouble) {
    const old = st.lastSync !== null && Date.now() - st.lastSync > STALE_MS ? ` · עודכן ${hhmm(st.lastSync)}` : '';
    // (owner, 9 Dec) "אין חיבור" only when the network refused at once; a request with no answer in time is the server's silence
    text = `${st.status === 'offline' ? (st.noAnswer ? 'השרת לא עונה, מנסה שוב' : 'אין חיבור') : 'שגיאת שרת, מנסה שוב'}${waiting}${old}`;
  } else if (sending) text = slow ? `מסנכרן${waiting}` : '';
  else if (lazy) text = st.slowCheck ? 'מתעדכן…' : `עדכני לשעה ${hhmm(st.lastSync!)}`;
  else text = st.lastSync !== null && Date.now() - st.lastSync > UPDATING_OLD_MS ? `מתעדכן… · עודכן לאחרונה ${hhmm(st.lastSync)}` : 'מתעדכן…';
  if (on) last.current = { text, dot: !lazy || st.slowCheck, bad: trouble };
  const show = last.current;
  return (
    <div
      class={`syncmark ${show.bad ? 'bad' : ''} ${on ? '' : 'off'}`}
      role="status"
      aria-hidden={!on}
      aria-label={on ? show.text || 'מסנכרן' : undefined}
      data-testid="banner-sync"
      data-state={!on ? 'off' : trouble ? st.status : sending ? 'sending' : lazy ? (st.slowCheck ? 'checking' : 'current') : 'checking'}
    >
      {show.dot && <i />}
      {show.text && <span data-testid={on ? 'sync-text' : undefined}>{show.text}</span>}
    </div>
  );
}

/** One − / + button of the toast after a bottle (a plain function, not a component). */
function amountButton(t: Toast, delta: number) {
  return (
    <button
      type="button"
      key={delta}
      disabled={t.done === 'undo'}
      data-testid={`toast-ml-${delta > 0 ? 'plus' : 'minus'}-${Math.abs(delta)}`}
      onClick={() => {
        count('toast.amount');
        const r = t.amount?.step(delta);
        if (r) updateToast(t.id, { text: r.text, amount: { ...t.amount!, ml: r.ml, suggest: r.suggest }, done: 'amount' }, BOTTLE_TOAST_MS);
      }}
    >
      {delta > 0 ? `+${delta}` : `−${-delta}`}
    </button>
  );
}

function ToastView() {
  const t = useToast();
  if (!t) return null;
  // gone by itself: invisible, but its place still catches a tap that was aimed at it (owner bug: the tap opened what lay under it)
  const gone = isToastGone();
  return (
    <div
      class={`toast ${t.tone ?? 'ok'}${gone ? ' gone' : ''}`}
      role="status"
      aria-live="polite"
      aria-hidden={gone}
      data-testid="toast"
      data-gone={gone ? '1' : undefined}
      key={t.id}
      onPointerDown={() => holdToast(t.id)}
      onPointerUp={() => releaseToast(t.id)}
      onPointerCancel={() => releaseToast(t.id)}
    >
      <div class="trow">
      <span data-testid="toast-text">{t.text}</span>
      {t.undo && (
        <button
          type="button"
          data-testid="toast-undo"
          class={t.done === 'undo' ? 'on' : ''}
          aria-pressed={t.done === 'undo'}
          disabled={t.done === 'undo'}
          onClick={() => {
            count('toast.undo');
            t.undo?.();
            // (owner) a moment with "ביטול" lit, then gone; a failure has already put its own toast in place (another id: no change)
            updateToast(t.id, { text: 'בוטל', done: 'undo' }, TOAST_DONE_MS);
          }}
        >
          ביטול
        </button>
      )}
      {t.action && !t.action.note && (
        <button
          type="button"
          data-testid="toast-action"
          disabled={t.done === 'undo'}
          onClick={() => {
            count('toast.wake');
            hideToast();
            t.action?.run();
          }}
        >
          {t.action.label}
        </button>
      )}
      </div>
      {t.action?.note && (
        // (owner) e.g. a feed while the baby is marked asleep: the offer to mark the wake-up, set apart from the confirmation
        <div class="tact" data-testid="toast-asleep">
          <span>
            <span class="emo">
              <Emo s="🌙" />
            </span>{' '}
            <span data-testid="toast-asleep-text">{t.action.note}</span>
          </span>
          <button
            type="button"
            data-testid="toast-action"
            disabled={t.done === 'undo'}
            onClick={() => {
              count('toast.wake');
              hideToast();
              t.action?.run();
            }}
          >
            <span class="emo">
              <Emo s="☀️" v="wake" />
            </span>{' '}
            {t.action.label}
          </button>
        </div>
      )}
      {t.double && t.done !== 'undo' && (
        // (owner, F1) the other parent logged exactly the same a few minutes before: delete this one, theirs stays
        <div class="tact" data-testid="toast-double">
          <span>
            <span class="emo">
              <Emo s="👥" />
            </span>{' '}
            <span data-testid="toast-double-text">{t.double.text}</span>
          </span>
          <span class="tbtns">
            <button
              type="button"
              data-testid="toast-double-delete"
              onClick={() => {
                count('double.delete');
                t.undo?.();
                updateToast(t.id, { text: t.double!.kept, done: 'undo' }, DOUBLE_DONE_MS);
              }}
            >
              מחיקת הרישום שלי
            </button>
          </span>
        </div>
      )}
      {t.amount && !t.double && (
        // (owner, F18) the amount of the bottle just logged; each tap keeps the toast a little longer
        <div class="tback tamt" data-testid="toast-amount">
          {t.amount.ml === null ? (
            // (owner, F22) a bottle logged without an amount: one button gives it the kind's default, then − / + as usual
            <button
              type="button"
              disabled={t.done === 'undo'}
              data-testid="toast-ml-add"
              onClick={() => {
                count('toast.amount');
                const r = t.amount?.step(0);
                if (r) updateToast(t.id, { text: r.text, amount: { ...t.amount!, ml: r.ml, suggest: r.suggest }, done: 'amount' }, BOTTLE_TOAST_MS);
              }}
            >
              + כמות
            </button>
          ) : (
            <>
              {TOAST_ML.filter((d) => d < 0).map((d) => amountButton(t, d))}
              <b data-testid="toast-ml">{t.amount.ml} מ״ל</b>
              {TOAST_ML.filter((d) => d > 0).map((d) => amountButton(t, d))}
            </>
          )}
        </div>
      )}
      {t.amount?.suggest && t.done !== 'undo' && !t.double && (
        // (owner, F18) the same amount again and again: offer to make it the default of this kind
        <div class="tact" data-testid="toast-suggest">
          <span data-testid="toast-suggest-text">{t.amount.suggest.text}</span>
          <span class="tbtns">
            <button
              type="button"
              data-testid="toast-suggest-yes"
              onClick={() => {
                t.amount!.suggest!.yes();
                updateToast(t.id, { text: `ברירת המחדל עודכנה ל-${t.amount!.ml} מ״ל`, amount: { ...t.amount!, suggest: null } }, BOTTLE_TOAST_MS);
              }}
            >
              עדכון
            </button>
            <button
              type="button"
              data-testid="toast-suggest-no"
              onClick={() => {
                t.amount!.suggest!.no();
                updateToast(t.id, { amount: { ...t.amount!, suggest: null } }, BOTTLE_TOAST_MS);
              }}
            >
              לא עכשיו
            </button>
          </span>
        </div>
      )}
      {t.offer && t.done !== 'undo' && (
        // (owner, feedback #6) after a medicine's last dose: archive it from here (it replaces this toast with its own)
        <div class="tact" data-testid="toast-offer">
          <span data-testid="toast-offer-text">{t.offer.text}</span>
          <span class="tbtns">
            <button type="button" data-testid="toast-offer-yes" onClick={() => t.offer!.act()}>
              {t.offer.label}
            </button>
          </span>
        </div>
      )}
      {t.earlier && !t.double && (
        // two taps to log something that happened a little while ago: the button, then one of these (owner)
        <div class="tback" data-testid="toast-earlier">
          <span>היה לפני</span>
          {EARLIER_MIN.map((m) => (
            <button
              type="button"
              key={m}
              class={t.earlier?.chosen === m ? 'on' : ''}
              aria-pressed={t.earlier?.chosen === m}
              disabled={t.done === 'undo'}
              data-testid={`toast-back-${m}`}
              onClick={() => {
                count('toast.earlier');
                const text = t.earlier?.pick(m);
                // (owner) the new time with the minute lit for a moment, then the toast goes; after a bottle it stays a little
                // longer, so the amount can still be set
                if (text) updateToast(t.id, { text, earlier: { ...t.earlier!, chosen: m }, done: 'earlier' }, t.sticky ? BOTTLE_TOAST_MS : TOAST_DONE_MS);
              }}
            >
              {m}
            </button>
          ))}
          <span>דק׳</span>
        </div>
      )}
    </div>
  );
}

/** History has one row per sleep: a finished sleep opens on its wake-up (owner agreed), an open one on falling asleep. */
const historyFocus = (e: BabyEvent): Moment | undefined => (e.type === 'sleep' ? (e.end ? 'end' : 'start') : undefined);

/**
 * (F29 stage 2) A babysitter's link (`#j=`), read once and taken off the address (a reload must not open it again). It is
 * used on a phone with no connection, or a babysitter's phone given another link; a parent's or a caregiver's phone ignores it.
 */
function takeSitterLink(): { url: string; secret: string } | null {
  if (typeof location === 'undefined') return null;
  const link = decodeSitterLink(location.hash);
  if (location.hash.startsWith('#j=')) history.replaceState(null, '', location.pathname + location.search);
  if (!link) return null;
  const cfg = engine.getConfig();
  // (review) a babysitter's phone takes a new link (after its access ended or was revoked); the same link opened again is
  // just the way back into the app
  return !cfg || (cfg.role === 'sitter' && cfg.link !== linkMark(link.secret)) ? link : null;
}
const sitterLink = takeSitterLink();

/** After a reload for the theme, the parent is back on the tab they were on, scrolled where they were. */
const restored = takeNav();
const startTab: Tab = TABS.some(([id]) => id === restored?.tab) ? (restored!.tab as Tab) : 'home';
if (startTab === 'settings') restoreSettingsCat(restored?.cat);

export function App() {
  const st = useEngine();
  // `n` changes when the current tab is tapped again: its screen starts over (e.g. Settings > medicines back to Settings).
  const [{ tab, n }, setNav] = useState<{ tab: Tab; n: number }>({ tab: startTab, n: 0 });
  const tabNow = useRef(tab);
  tabNow.current = tab;
  useTheme(() => ({ tab: tabNow.current, scroll: document.querySelector('.main')?.scrollTop ?? 0, cat: openSettingsCat() }));
  useEffect(() => {
    if (!restored?.scroll) return;
    requestAnimationFrame(() => document.querySelector('.main')?.scrollTo(0, restored.scroll));
  }, []);
  const [form, setFormState] = useState<{ mode: 'add' | 'edit'; event?: BabyEvent; focus?: Moment; wake?: boolean } | null>(null);
  const [medsOpen, setMedsState] = useState(false);
  // A form or the medicines window takes the screen: the toast of the last tap would lie over its buttons (owner: "ביטול"
  // must always be reachable), so it goes, at the moment of opening (not in an effect: an effect that ran late could also
  // remove the toast that saving the form shows).
  const setForm = (f: typeof form) => {
    if (f) hideToast();
    setFormState(f);
  };
  const [bottleOpen, setBottleState] = useState(false);
  const setBottleOpen = (open: boolean) => {
    if (open) hideToast();
    setBottleState(open);
  };
  const [tummyOpen, setTummyState] = useState(false);
  const setTummyOpen = (open: boolean) => {
    if (open) hideToast();
    setTummyState(open);
  };
  // (owner, F30) the pumping window, and the amount of one pump ("+ פרטים" on its row)
  const [pumpOpen, setPumpState] = useState(false);
  const setPumpOpen = (open: boolean) => {
    if (open) hideToast();
    setPumpState(open);
  };
  const [pumpMl, setPumpMlState] = useState<BabyEvent | null>(null);
  const setPumpMl = (e: BabyEvent | null) => {
    if (e) hideToast();
    setPumpMlState(e);
  };
  const setMedsOpen = (open: boolean) => {
    if (open) hideToast();
    setMedsState(open);
  };
  // (F29 stage 2) a babysitter: the link being opened, the welcome once joined, the end of its access (a timer, not a clock)
  const [joining, setJoining] = useState(sitterLink);
  // (review) a link opened in the tab the app is already in changes only the address's hash: no reload, so read it here
  useEffect(() => {
    const onHash = () => {
      const link = takeSitterLink();
      if (link) setJoining(link);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [welcome, setWelcome] = useState(false);
  const cfg = engine.getConfig();
  const ends = sitterEnds(cfg);
  const [ticks, tick] = useState(0);
  useEffect(() => {
    if (!(ends > Date.now())) return;
    const t = setTimeout(() => tick((v) => v + 1), Math.min(ends - Date.now() + 500, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [ends]);
  // (consent) an agreement this phone kept but could not send yet goes now (and at every opening until the server took it)
  const who = cfg ? { url: cfg.url, me: cfg.me } : null;
  useEffect(() => {
    if (who && cfg?.role !== 'sitter' && consentOn()) void sendConsent(who, usage.installId(), (req) => engine.ask(req));
  }, [who?.url, who?.me]);
  // (F33) the insights marked for the widget go to the sheet from a parent's phone of the owner's server (the sheet link says so)
  useEffect(
    () =>
      startWidgetSync({
        url: () => {
          const c = engine.getConfig();
          return c && !c.role && engine.getState().sheetUrl ? c.url : null;
        },
        me: () => engine.getConfig()?.me,
        state: () => engine.getState(),
        ask: (req) => engine.ask(req),
        subscribe: engine.subscribe,
      }),
    [],
  );
  // read once per person and after an agreement (tick), not on every render of the app (review)
  const agreed = useMemo(() => !consentOn() || agreedNow(who), [who?.url, who?.me, ticks]); // (F34) off: never asks

  if (joining) return <SitterJoin link={joining} onJoined={() => (setJoining(null), setWelcome(true))} />;
  if (!st.configured) return <Install />;
  const sitter = cfg?.role === 'sitter';
  if (sitter && (st.status === 'auth' || !(ends > Date.now()))) return <SitterEnded />;
  if (sitter && welcome) return <SitterWelcome onStart={() => setWelcome(false)} />;
  /** (owner, 12 Dec) a babysitter's tap on an entry it may not change says why instead of opening it */
  const mayEdit = (e: BabyEvent): boolean => {
    if (!sitter || sitterMayEdit(e, cfg!.me, st.settings.renamed, Date.now())) return true;
    showToast({ text: SITTER_EDIT_TEXT, tone: 'warn' });
    return false;
  };
  const tabs = sitter ? TABS.filter(([id]) => id !== 'summary') : TABS;
  // (F29) a permanent caregiver removed by the parents: this device's key no longer works
  if (st.status === 'auth' && engine.getConfig()?.role === 'carer') return <Disconnected />;

  return (
    <>
      {/* (owner bug, 22 Dec) every part has a guard: an error in one never takes the tab bar with it (see Guard.tsx) */}
      <Guard name="banner">
        <Banner />
      </Guard>
      {/* One scroll container per tab (no shared scroll offset). Home is a fixed screen: nothing on it can be dragged out of place. */}
      <main class={`main ${tab === 'home' ? 'fixed' : ''}`} key={`${tab}-${n}`}>
        <Guard name={tab}>
        {tab === 'home' && <Home onEdit={(event, focus) => mayEdit(event) && setForm({ mode: 'edit', event, focus })} onAddLate={() => setForm({ mode: 'add' })} onOpenMeds={() => (count('meds.window'), setMedsOpen(true))} onOpenBottle={() => (count('bottle.window'), setBottleOpen(true))} onOpenTummy={() => (count('tummy.window'), setTummyOpen(true))} onOpenPump={() => (count('pump.window'), setPumpOpen(true))} onAddPumpMl={(event) => mayEdit(event) && setPumpMl(event)} onFixWake={(event) => (count('sleep.forgotWake'), mayEdit(event) && setForm({ mode: 'edit', event, focus: 'end', wake: true }))} />}
        {tab === 'history' && <History onEdit={(event) => mayEdit(event) && setForm({ mode: 'edit', event, focus: historyFocus(event) })} />}
        {tab === 'summary' && !sitter && <Summary />}
        {tab === 'settings' && <Settings />}
        </Guard>
      </main>
      <Guard name="toast">
        <ToastView />
      </Guard>
      <nav class="tabs" aria-label="ניווט">
        {tabs.map(([id, icon, label]) => (
          <button type="button" key={id} class={tab === id ? 'on' : ''} data-testid={`tab-${id}`} aria-current={tab === id ? 'page' : undefined} onClick={() => (count(`tab.${id}`), setNav((v) => ({ tab: id, n: v.tab === id ? v.n + 1 : v.n })))}>
            <span class="ti">
              <Emo s={icon} />
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
      <Guard name="window">
      {medsOpen && <MedsWindow onClose={() => setMedsOpen(false)} />}
      {bottleOpen && <BottleWindow onClose={() => setBottleOpen(false)} />}
      {tummyOpen && <TummyWindow onClose={() => setTummyOpen(false)} />}
      {pumpOpen && <PumpWindow onClose={() => setPumpOpen(false)} />}
      {pumpMl && <PumpMlWindow event={pumpMl} onClose={() => setPumpMl(null)} />}
      {/* (consent, owner 17-20 Dec) everyone already connected agrees once on each phone; a babysitter gets a notice instead */}
      {!sitter && !agreed && <ConsentAgain onDone={(u) => (agree(who!, u, newConsentId), tick((v) => v + 1), void sendConsent(who, usage.installId(), (req) => engine.ask(req)))} />}
      {form && <EventForm mode={form.mode} event={form.event} focus={form.focus} wake={form.wake} onClose={() => setForm(null)} />}
      </Guard>
    </>
  );
}
