import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { NightMode, NightTint } from '../config';
import { count, engine, usage, setNightMode, setMotion, setNightTint, setPumpIconPref, setTummyIconPref, useEngine, usePrefs } from '../state';
import { TUMMY_GOALS, TUMMY_ICONS, tummyOf } from '../../shared/activity';
import { PUMP_ICONS, pumpOn } from '../../shared/pump';
import { KIND_ICON } from '../labels';
import { Medicines } from './Medicines';
import { amountStepper } from './Amount';
import { BOTTLE_MAX_ML, BOTTLE_STEP_ML, bottleKindsOn, defaultMl, feedingOf, measureKey, measures } from '../../shared/bottle';
import { DateField } from './DateField';
import { ageText } from '../labels';
import { localDate, parseLocal } from '../../shared/tz';
import { Feedback, copyUsage } from './Feedback';
import { Privacy } from './Privacy';
import { PrivacyOld } from './PrivacyOld';
import { consentOn } from '../flags';
import { agree, newConsentId, sendConsent, usageAllowed } from '../consent';
import { SyncLog } from './SyncLog';
import { Emo } from '../Emo';
import type { IconVariant } from '../icons';
import type { Settings as SettingsData } from '../../shared/types';
import { People, untilText } from './People';
import { hoursLeftText } from './Sitter';

const NIGHT: [NightMode, string][] = [
  ['auto', 'אוטומטי'],
  ['always', 'תמיד'],
  ['never', 'אף פעם'],
];

const SEX: ['boy' | 'girl', string][] = [
  ['boy', 'בן'],
  ['girl', 'בת'],
];

/** (owner, F18) the kinds of feeding a family can turn on */
const FEEDING: ['breast' | 'expressed' | 'formula', string, string][] = [
  ['breast', 'הנקה', 'הנקה ימין ושמאל, והצד הבא'],
  ['expressed', 'בקבוק חלב שאוב', ''],
  ['formula', 'בקבוק תמ״ל', ''],
];

/**
 * (owner, F24, 6 Dec) Settings is a screen of categories, each opening its own page: parents come here rarely, so a short
 * list with a line of what is set beats one long page. The icon's circle is in the category's colour (by day).
 */
type Cat = 'family' | 'feeding' | 'activity' | 'medicines' | 'behaviour' | 'feedback' | 'advanced';
const CAT_TONE: Record<Cat, string> = { family: 'fam', feeding: 'feed', activity: 'tummy', medicines: 'meds', behaviour: 'sleep', feedback: 'fb', advanced: 'other' };

/** One row of the categories list (a plain function, not a component defined inside one). */
function catRow(id: Cat, icon: string, title: string, sub: string, open: (c: Cat) => void, v?: IconVariant): JSX.Element {
  return (
    <button type="button" class={`srow t-${CAT_TONE[id]}`} key={id} data-testid={`set-${id}`} onClick={() => open(id)}>
      <span class="sic emo"><Emo s={icon} v={v} /></span>
      <span class="stx">
        <b>{title}</b>
        <small>
          <bdi>{sub}</bdi>
        </small>
      </span>
      <span class="sch" aria-hidden="true">
        ‹
      </span>
    </button>
  );
}

const TINT: [NightTint, string][] = [
  ['amber', 'ענבר'],
  ['red', 'אדום עמום'],
];

const CATS = Object.keys(CAT_TONE) as Cat[];
/** The open category, for the nav saved before a theme reload; `pending` is the one to reopen after it (read once). */
let current: Cat | null = null;
let pending: Cat | null = null;
export const openSettingsCat = (): string | undefined => current ?? undefined;
export function restoreSettingsCat(c: unknown): void {
  pending = CATS.includes(c as Cat) ? (c as Cat) : null;
}

export function Settings() {
  const st = useEngine();
  const prefs = usePrefs();
  const me = engine.getConfig()?.me ?? '';
  // (F29, owner 12 Dec) a permanent caregiver does not change family settings: read-only details, no feeding / activity / medicines
  const carer = engine.getConfig()?.role === 'carer';
  // (F29 stage 2, owner 12 Dec) a babysitter: "הגישה שלי", "תצוגה והתנהגות", "משוב" (send only), "פרטיות ותנאים"
  const sitter = engine.getConfig()?.role === 'sitter';
  const on = consentOn(); // (F34) off: the page, its row and its button as before the feature
  const cfgNow = engine.getConfig();
  const cfgWho = cfgNow ? { url: cfgNow.url, me: cfgNow.me } : null;
  const ends = engine.getConfig()?.ends ?? '';
  const [baby, setBaby] = useState(st.settings.babyName);
  const [p1, setP1] = useState(st.settings.parents[0]);
  const [p2, setP2] = useState(st.settings.parents[1]);
  const [win, setWin] = useState(String(st.settings.mergeWindowMin));
  const [usageMsg, setUsageMsg] = useState('');
  // tapping the tab again remounts this screen and so returns to the list; only a theme reload reopens a category
  const [cat, setCat] = useState<Cat | null>(() => {
    const p = pending;
    pending = null;
    return p;
  });
  useEffect(() => {
    current = cat;
    return () => void (current = null);
  }, [cat]);
  // a category opens at its top, and the list comes back where it was left (the top)
  // At once when the page is drawn (a layout effect: an effect after paint could undo a scroll the parent already made, and
  // CI lost one that way); not on mount: each tab has a fresh scroll container, and after a theme reload App restores it.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (mounted.current) document.querySelector('.main')?.scrollTo(0, 0);
    mounted.current = true;
  }, [cat]);
  const [msg, setMsg] = useState('');
  const [msgWhere, setMsgWhere] = useState<'details' | 'feeding'>('details');
  const [confirmReset, setConfirmReset] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const synced = useRef(JSON.stringify([st.settings.babyName, st.settings.parents[0], st.settings.parents[1], st.settings.mergeWindowMin]));

  // Pick up server changes (e.g. the other parent renamed something), but only when the values really
  // changed and never over something that is being typed.
  useEffect(() => {
    const now = JSON.stringify([st.settings.babyName, st.settings.parents[0], st.settings.parents[1], st.settings.mergeWindowMin]);
    if (now === synced.current) return;
    synced.current = now;
    if (dirty) return;
    setBaby(st.settings.babyName);
    setP1(st.settings.parents[0]);
    setP2(st.settings.parents[1]);
    setWin(String(st.settings.mergeWindowMin));
  }, [st.settings.babyName, st.settings.parents[0], st.settings.parents[1], st.settings.mergeWindowMin, dirty]);

  const edit = (set: (v: string) => void) => (e: Event) => {
    setDirty(true);
    setMsg('');
    set((e.target as HTMLInputElement).value);
  };

  const save = (where: 'details' | 'feeding') => {
    setMsgWhere(where);
    const n = Number(win);
    const res = engine.dispatch({
      action: 'settings',
      set: { babyName: baby.trim(), parents: [p1.trim(), p2.trim()], mergeWindowMin: n },
    });
    if (!res.ok) return setMsg(res.error === 'name_taken' ? 'לא נשמר: השם הזה כבר של ההורה השני או של מטפל קבוע. צריך לבחור שם אחר.' : 'לא נשמר: צריך שם לכל אחד מההורים ולתינוק, וחלון איחוד בין 0 ל-180 דקות');
    // keep "who am I" pointing at the same parent if that name was edited
    const old = st.settings.parents;
    if (me === old[0] && p1.trim() !== old[0]) engine.setMe(p1.trim());
    else if (me === old[1] && p2.trim() !== old[1]) engine.setMe(p2.trim());
    setDirty(false);
    setMsg('נשמר');
  };

  if (privacyOpen) {
    return (
      <section class="page" data-testid="settings">
        {!on && <PrivacyOld onBack={() => setPrivacyOpen(false)} />}
        {on && <Privacy onBack={() => setPrivacyOpen(false)} usage={sitter || !cfgWho ? undefined : { on: usageAllowed(cfgWho), set: (on) => (agree(cfgWho, on, newConsentId), void sendConsent(cfgWho, usage.installId(), (req) => engine.ask(req))) }} />}
      </section>
    );
  }

  if (logOpen) {
    return (
      <section class="page" data-testid="settings">
        <SyncLog onBack={() => setLogOpen(false)} />
      </section>
    );
  }

  // (owner, 6 Dec) the medicines category opens the medicines screen itself (it had a page with one button leading there);
  // as a category it comes back after a theme reload too
  if (cat === 'medicines') {
    return (
      <section class="page" data-testid="settings">
        <Medicines onBack={() => setCat(null)} />
      </section>
    );
  }
  // (owner, 7 Dec) feedback is a category of its own, above "מתקדם", opening the feedback screen itself (it was a button inside
  // "מתקדם"): easier to find, so parents (and other families) leave more of it
  if (cat === 'feedback') {
    return (
      <section class="page" data-testid="settings">
        <Feedback onBack={() => setCat(null)} cat />
      </section>
    );
  }

  const feeding = feedingOf(st.settings);
  const tummy = tummyOf(st.settings);
  // (F21) this phone's icon, set with its prefs (usePrefs above re-renders on a change)
  const tummyIcon = KIND_ICON.tummy;
  // (owner, F30) this phone's pumping drawing
  const pumpIcon = KIND_ICON.pump_left;
  const pump = pumpOn(st.settings);
  const activeMeds = st.settings.medicines.filter((m) => m.status === 'active');
  const openFeedback = (c: Cat) => (count('settings.feedback'), setCat(c));
  const msgAt = (where: 'details' | 'feeding') => msg && msgWhere === where && <span data-testid="settings-msg">{msg}</span>;
  return (
    <section class="page" data-testid="settings">
      {cat === null ? (
        <>
          <h2>הגדרות</h2>
          <div class="smenu" data-testid="settings-menu">
            {sitter && catRow('family', '👤', 'הגישה שלי', [me, ends ? `עד ${untilText(ends, localDate(Date.now()))}` : ''].filter(Boolean).join(' · '), setCat)}
            {!sitter && catRow('family', '👤', 'אני והמשפחה', [me, st.settings.babyName.trim(), st.settings.babyBirth ? ageText(st.settings.babyBirth, localDate(Date.now())) : '', carersLine(st.settings.carers), st.sitters ? 'בייביסיטר' : ''].filter(Boolean).join(' · '), setCat)}
            {!carer && !sitter && catRow('feeding', '🍼', 'האכלה', [...FEEDING.filter(([k]) => feeding[k]).map(([, label]) => label), pump ? 'שאיבה' : ''].filter(Boolean).join(' · '), setCat)}
            {!carer && !sitter && catRow('activity', tummyIcon, 'פעילות', tummy.on ? `זמן בטן${tummy.goal ? ` · מטרה ${tummy.goal} ביום` : ''}` : 'כבוי', setCat)}
            {!carer && !sitter && catRow('medicines', '💊', 'תוספים ותרופות', activeMeds.length ? activeMeds.map((m) => m.name).join(' · ') : 'אין תרופות פעילות', setCat, 'supplements')}
            {catRow('behaviour', '🌙', 'תצוגה והתנהגות', `מצב לילה: ${NIGHT.find(([id]) => id === prefs.nightMode)?.[1] ?? ''} · ${TINT.find(([id]) => id === prefs.nightTint)?.[1] ?? ''} · תנועות ${(prefs.motion ?? 'on') === 'on' ? 'פועלות' : 'כבויות'}`, setCat)}
            {catRow('feedback', '🐞', 'משוב', 'באג, רעיון או שאלה', openFeedback)}
            {!sitter && catRow('advanced', '🛠️', 'מתקדם', 'סנכרון, יומן סנכרון, ניתוק', setCat)}
            {/* (consent, owner 17-20 Dec) for everyone; the usage counts' switch is inside (not for a babysitter). (F34) off: a
                babysitter's row only, as before */}
            {(on || sitter) && (
            <button type="button" class="srow t-other" data-testid="set-privacy" onClick={() => setPrivacyOpen(true)}>
              <span class="sic emo">
                {on ? <Emo s="📋" v="privacy" /> : <Emo s="🛠️" />}
              </span>
              <span class="stx">
                <b>פרטיות ותנאים</b>
                <small>{sitter ? 'איפה הנתונים ומי רואה אותם' : `איפה הנתונים, מי רואה · ספירות שימוש ${usageAllowed(cfgWho) ? 'פועלות' : 'כבויות'}`}</small>
              </span>
              <span class="sch" aria-hidden="true">
                ‹
              </span>
            </button>
            )}
          </div>
        </>
      ) : (
        <button type="button" class="sback" data-testid="settings-back" onClick={() => setCat(null)}>
          <span aria-hidden="true">›</span> הגדרות
        </button>
      )}

      {cat === 'family' && sitter && section('family', '👤', 'הגישה שלי', [
        <p key="a" class="pnote" data-testid="sitter-access">
          הרישומים שלך נשמרים בשם <bdi>{me}</bdi>.
        </p>,
        <p key="b" class="pnote" data-testid="sitter-access-until">
          {ends ? `הגישה בתוקף עד ${untilText(ends, localDate(Date.now()))} (${hoursLeftText(parseLocal(ends), Date.now())}). ` : ''}ההורים יכולים לבטל אותה בכל שלב.
        </p>,
      ])}
      {cat === 'family' && carer && section('family', '👤', 'אני והמשפחה', carerFamily(st.settings, me))}
      {cat === 'family' && !carer && !sitter && section('family', '👤', 'אני והמשפחה', [
        <h3 key="h1">מי אני (במכשיר הזה)</h3>,
        <div class="chips" role="radiogroup" key="me">
          {st.settings.parents.map((p) => (
            <button type="button" key={p} class={`chip ${p === me ? 'on' : ''}`} data-testid="me-option" onClick={() => engine.setMe(p)}>
              {p}
            </button>
          ))}
        </div>,
        <h3 key="h2">פרטים (נשמרים בגיליון)</h3>,
        <label class="fl" key="l1">
          שם התינוק
        </label>,
        <input key="i1" data-testid="baby-name" value={baby} maxLength={40} onInput={edit(setBaby)} />,
        // (owner) the wording follows it ("ישן" / "ישנה", "התעורר" / "התעוררה"); saved at once, for both phones
        <div class="chips" role="radiogroup" aria-label="בן או בת" key="sex">
          {SEX.map(([id, label]) => (
            <button
              type="button"
              key={id}
              role="radio"
              aria-checked={(st.settings.babySex ?? 'boy') === id}
              class={`chip ${(st.settings.babySex ?? 'boy') === id ? 'on' : ''}`}
              data-testid={`sex-${id}`}
              onClick={() => engine.dispatch({ action: 'settings', set: { babySex: id } })}
            >
              {label}
            </button>
          ))}
        </div>,
        // (owner) date of birth, saved at once for both phones, with the age under it
        <label class="fl" key="lb">
          תאריך לידה
        </label>,
        <DateField key="birth" testId="baby-birth" value={st.settings.babyBirth ?? ''} max={localDate(Date.now())} placeholder="לבחירת תאריך" onChange={(d) => engine.dispatch({ action: 'settings', set: { babyBirth: d } })} />,
        st.settings.babyBirth ? (
          <p class="muted" key="age" data-testid="baby-age">
            גיל: {ageText(st.settings.babyBirth, localDate(Date.now()))}
          </p>
        ) : null,
        <label class="fl" key="l2">
          הורה 1
        </label>,
        <input key="i2" data-testid="parent-1" value={p1} maxLength={20} onInput={edit(setP1)} />,
        <label class="fl" key="l3">
          הורה 2
        </label>,
        <input key="i3" data-testid="parent-2" value={p2} maxLength={20} onInput={edit(setP2)} />,
        <div class="actions" key="a">
          <button type="button" class="primary" data-testid="save-settings" onClick={() => save('details')}>
            שמירה
          </button>
          {msgAt('details')}
        </div>,
      ])}
      {cat === 'family' && !sitter && <People />}

      {cat === 'feeding' && section('feeding', '🍼', 'האכלה', [
        <h3 key="h">סוגי האכלה (לשני הטלפונים)</h3>,
        ...FEEDING.map(([k, label, sub]) => {
          const on = feeding[k];
          // at least one kind stays on
          const last = on && FEEDING.filter(([x]) => feeding[x]).length === 1;
          return (
            <button
              type="button"
              key={k}
              class="prow"
              role="switch"
              aria-checked={on}
              data-testid={`feeding-${k}`}
              disabled={last}
              // (owner, F22) a bottle kind turned on whose amount choice was never made starts as "ללא מדידה"
              onClick={() => engine.dispatch({ action: 'settings', set: { feeding: { ...feeding, [k]: !on, ...(k !== 'breast' && !on && feeding[measureKey(k)] === undefined ? { [measureKey(k)]: false } : {}) } } })}
            >
              <span class="t">
                <b>{label}</b>
                {sub && <small>{sub}</small>}
              </span>
              <span class={`sw ${on ? 'on' : ''}`} />
            </button>
          );
        }),
        bottleKindsOn(feeding).length > 0 && <h3 key="h2">כמות בבקבוק</h3>,
        // (owner, F22) per kind: "ללא מדידה" (a bottle is logged without ml) or a default amount
        ...bottleKindsOn(feeding).flatMap((k) => [
          <button
            type="button"
            key={`measure-${k}`}
            class="prow"
            role="switch"
            aria-checked={!measures(feeding, k)}
            data-testid={`no-measure-${k}`}
            onClick={() => engine.dispatch({ action: 'settings', set: { feeding: { ...feeding, [measureKey(k)]: !measures(feeding, k) } } })}
          >
            <span class="t">
              <b>{k === 'formula' ? 'תמ״ל' : 'חלב שאוב'}: ללא מדידה</b>
              <small>{measures(feeding, k) ? 'כל בקבוק נרשם עם כמות' : 'בלי מ״ל; אפשר להוסיף כמות לבקבוק מסוים'}</small>
            </span>
            <span class={`sw ${measures(feeding, k) ? '' : 'on'}`} />
          </button>,
          measures(feeding, k) && (
            <div class="prow" key={`ml-${k}`}>
              <span class="t">
                <b>ברירת מחדל</b>
              </span>
              {amountStepper({
                value: defaultMl(feeding, k),
                min: BOTTLE_STEP_ML,
                max: BOTTLE_MAX_ML,
                testId: `default-ml-${k}`,
                label: k === 'formula' ? 'תמ״ל' : 'חלב שאוב',
                onChange: (ml) => engine.dispatch({ action: 'settings', set: { feeding: { ...feeding, [k === 'formula' ? 'formulaMl' : 'expressedMl']: ml } } }),
              })}
            </div>
          ),
        ]),
        bottleKindsOn(feeding).length > 0 && (
          <p class="muted" key="m">
            כל בקבוק חדש מתחיל מההגדרה של הסוג שלו, ואפשר לתקן מיד אחרי הרישום. המינונים לפי הנחיית הרופא או האריזה.
          </p>
        ),
        // (owner, F30) pumping: on or off for both phones (off by default), and this phone's drawing
        <h3 key="h-pump">שאיבה (לשני הטלפונים)</h3>,
        <button
          type="button"
          key="pump"
          class="prow"
          role="switch"
          aria-checked={pump}
          data-testid="feeding-pump"
          onClick={() => engine.dispatch({ action: 'settings', set: { feeding: { ...feeding, pump: !pump } } })}
        >
          <span class="t">
            <b>רישום שאיבה</b>
            <small>כפתור במסך הבית: שמאל, ימין או שני הצדדים</small>
          </span>
          <span class={`sw ${pump ? 'on' : ''}`} />
        </button>,
        pump && <h3 key="h-pump-icon">אייקון (במכשיר הזה)</h3>,
        pump && (
          <div class="chips icons" role="radiogroup" aria-label="אייקון לשאיבה" key="pump-icon">
            {PUMP_ICONS.map((i) => (
              <button type="button" key={i} role="radio" aria-checked={i === pumpIcon} class={`chip ${i === pumpIcon ? 'on' : ''}`} data-testid={`pump-icon-${PUMP_ICONS.indexOf(i)}`} onClick={() => setPumpIconPref(i)}>
                <span class="emo">
                  <Emo s={i} />
                </span>
              </button>
            ))}
          </div>
        ),
        // (owner, 6 Dec) the merge window is about feedings (a bottle joins a nursing too): here, named for feedings
        <h3 key="h-merge">חלון איחוד האכלות (דקות)</h3>,
        <input key="w" data-testid="merge-window" type="number" inputMode="numeric" min={0} max={180} value={win} onInput={edit(setWin)} />,
        <p class="muted" key="wm">
          הנקות ובקבוקים בהפרש של עד כמה דקות זה מזה נספרים כהאכלה אחת (נשמר בגיליון, לשני ההורים).
        </p>,
        <div class="actions" key="a">
          <button type="button" class="primary" data-testid="save-merge" onClick={() => save('feeding')}>
            שמירה
          </button>
          {msgAt('feeding')}
        </div>,
      ])}

      {/* (owner, F21) tummy time: on or off for both phones, the parents' own goal, and this phone's icon */}
      {cat === 'activity' && section('activity', tummyIcon, 'פעילות', [
        <h3 key="h">מעקב אחר פעילות (לשני הטלפונים)</h3>,
        <button
          type="button"
          key="on"
          class="prow"
          role="switch"
          aria-checked={tummy.on}
          data-testid="tummy-on"
          onClick={() => engine.dispatch({ action: 'settings', set: { tummy: { ...tummy, on: !tummy.on } } })}
        >
          <span class="t">
            <b>זמן בטן</b>
            <small>קישור במסך הבית ושורה בסיכום</small>
          </span>
          <span class={`sw ${tummy.on ? 'on' : ''}`} />
        </button>,
        tummy.on && <h3 key="h2">מטרה ליום (לא חובה)</h3>,
        tummy.on && (
          <div class="chips" role="radiogroup" aria-label="מטרה ליום" key="goal">
            {TUMMY_GOALS.map((g) => (
              <button
                type="button"
                key={g}
                role="radio"
                aria-checked={g === tummy.goal}
                class={`chip ${g === tummy.goal ? 'on' : ''}`}
                data-testid={`tummy-goal-${g}`}
                onClick={() => engine.dispatch({ action: 'settings', set: { tummy: { ...tummy, goal: g } } })}
              >
                {g === 0 ? 'בלי' : g}
              </button>
            ))}
          </div>
        ),
        tummy.on && (
          <p class="muted" key="m">
            פעמים ביום. רק מה שאתם בוחרים, ואפשר לשנות בכל עת.
          </p>
        ),
        tummy.on && <h3 key="h3">אייקון (במכשיר הזה)</h3>,
        tummy.on && (
          <div class="chips icons" role="radiogroup" aria-label="אייקון" key="icon">
            {TUMMY_ICONS.map((i) => (
              <button type="button" key={i} role="radio" aria-checked={i === tummyIcon} class={`chip ${i === tummyIcon ? 'on' : ''}`} data-testid={`tummy-icon-${i}`} onClick={() => setTummyIconPref(i)}>
                <span class="emo"><Emo s={i} /></span>
              </button>
            ))}
          </div>
        ),
      ])}

      {cat === 'behaviour' && section('behaviour', '🌙', 'תצוגה והתנהגות', [
        <h3 key="h1">מצב לילה</h3>,
        <div class="chips" role="radiogroup" key="n">
          {NIGHT.map(([id, label]) => (
            <button type="button" key={id} class={`chip ${prefs.nightMode === id ? 'on' : ''}`} data-testid={`night-${id}`} onClick={() => setNightMode(id)}>
              {label}
            </button>
          ))}
        </div>,
        <p class="muted" key="nm">
          אוטומטי: בין 21:00 ל-07:00, או כשהמכשיר במצב כהה.
        </p>,
        <h3 key="h2">צבע מצב לילה</h3>,
        <div class="chips" role="radiogroup" key="t">
          {TINT.map(([id, label]) => (
            <button type="button" key={id} class={`chip ${prefs.nightTint === id ? 'on' : ''}`} data-testid={`tint-${id}`} onClick={() => setNightTint(id)}>
              {label}
            </button>
          ))}
        </div>,
        <p class="muted" key="tm">
          אדום עמום: פחות אור בחדר חשוך. נשמר רק במכשיר הזה.
        </p>,
        <h3 key="h-motion">תנועות עדינות</h3>,
        <div class="chips" role="radiogroup" key="motion">
          {(
            [
              ['on', 'פועלות'],
              ['off', 'כבויות'],
            ] as const
          ).map(([id, label]) => (
            <button type="button" key={id} class={`chip ${(prefs.motion ?? 'on') === id ? 'on' : ''}`} data-testid={`motion-${id}`} onClick={() => setMotion(id)}>
              {label}
            </button>
          ))}
        </div>,
        <p class="muted" key="mm">
          כפתור שנלחץ, הודעה וחלון שעולים, רישום חדש ברשימה. כבויות תמיד כשהאייפון מוגדר להפחתת תנועה (בהגדרות הנגישות). נשמר רק במכשיר הזה.
        </p>,
      ])}

      {cat === 'advanced' && section('advanced', '🛠️', 'מתקדם', [
        <h3 key="h1">סנכרון</h3>,
        <p class="muted" data-testid="sync-info" key="si">
          {st.pending ? `${st.pending} ממתינים לסנכרון` : 'הכל מסונכרן'}
          {st.lastSync ? ` · עודכן ${new Date(st.lastSync).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' })}` : ''}
        </p>,
        st.timing && (
          <p class="muted" data-testid="sync-timing" key="st">
            סנכרון אחרון: {secs(st.timing.totalMs)} ש׳{st.timing.serverMs !== null ? ` (מתוכן שרת ${secs(st.timing.serverMs)})` : ''}
            {st.timing.list ? ' · עם נתונים חדשים' : ' · בלי שינוי'}
          </p>
        ),
        <div class="actions" key="a1">
          <button type="button" data-testid="sync-now" onClick={() => void engine.refresh()}>
            סנכרון עכשיו
          </button>
          {st.sheetUrl && (
            <a class="btnlike" href={st.sheetUrl} target="_blank" rel="noopener noreferrer" data-testid="sheet-link">
              פתיחת הגיליון (במחשב)
            </a>
          )}
          {/* (owner) hidden behind a button: the times of the last syncs */}
          <button type="button" data-testid="open-sync-log" onClick={() => (count('settings.syncLog'), setLogOpen(true))}>
            יומן סנכרון
          </button>
          {/* (owner, 6 Dec) every server's usage, here rather than under "משפחות נוספות": only on the owner's server (a family's
              server never sends the sheet link), so a family never sees it; their server refuses the read anyway (send_only) */}
          {st.sheetUrl && (
            <button type="button" data-testid="usage-copy" onClick={() => copyUsage(setUsageMsg)}>
              העתקת נתוני שימוש
            </button>
          )}
        </div>,
        !!usageMsg && (
          <p class="muted" data-testid="usage-msg" role="status" key="um">
            {usageMsg}
          </p>
        ),
        <h3 key="h2">חיבור</h3>,
        <div class="actions" key="a2">
          <button
            type="button"
            class="danger"
            data-testid="reset"
            onClick={() => {
              if (!confirmReset) return setConfirmReset(true);
              engine.reset();
            }}
          >
            {confirmReset ? 'ללחוץ שוב כדי לנתק — הנתונים יימחקו מהמכשיר הזה' : 'ניתוק מהחשבון'}
          </button>
          {!on && (
            <button type="button" data-testid="open-privacy" onClick={() => setPrivacyOpen(true)}>
              פרטיות ותנאים
            </button>
          )}
        </div>,
        <p class="muted" key="v">
          גרסה {__APP_COMMIT__}
        </p>,
      ])}
    </section>
  );
}

/** Milliseconds as seconds with one decimal ("1.4"). */
const secs = (ms: number): string => (ms / 1000).toFixed(1);

/** (F29) the family row's line: how many permanent caregivers there are */
const carersLine = (carers: readonly string[] | undefined): string => (!carers?.length ? '' : carers.length === 1 ? 'מטפל קבוע אחד' : `${carers.length} מטפלים`);

/** (F29, owner 12 Dec) "אני והמשפחה" on a permanent caregiver's device: its own name, the family's details read-only. */
function carerFamily(s: SettingsData, me: string): JSX.Element[] {
  const sex = s.babySex ?? 'boy';
  return [
    <h3 key="h1">מי אני (במכשיר הזה)</h3>,
    <div class="chips" key="me">
      <span class="chip on" data-testid="me-option">
        <bdi>{me}</bdi>
      </span>
    </div>,
    <p class="muted pnote" key="n1">
      המכשיר הזה מחובר בשם <bdi>{me}</bdi>. רק ההורים יכולים לשנות את השם.
    </p>,
    <h3 key="h2">פרטים</h3>,
    <p class="muted pnote" key="n2">
      את פרטי התינוק ושמות ההורים משנים רק ההורים.
    </p>,
    <fieldset class="ro" disabled key="ro" data-testid="family-readonly">
      <label class="fl">שם התינוק</label>
      <input data-testid="baby-name" value={s.babyName} readOnly />
      <div class="chips" role="radiogroup" aria-label="בן או בת">
        {SEX.map(([id, label]) => (
          <button type="button" key={id} role="radio" aria-checked={sex === id} class={`chip ${sex === id ? 'on' : ''}`}>
            {label}
          </button>
        ))}
      </div>
      <label class="fl">תאריך לידה</label>
      <DateField testId="baby-birth" value={s.babyBirth ?? ''} max={localDate(Date.now())} placeholder="לא נקבע" onChange={() => undefined} />
      {s.babyBirth ? <p class="muted">גיל: {ageText(s.babyBirth, localDate(Date.now()))}</p> : null}
      <label class="fl">הורה 1</label>
      <input data-testid="parent-1" value={s.parents[0]} readOnly />
      <label class="fl">הורה 2</label>
      <input data-testid="parent-2" value={s.parents[1]} readOnly />
    </fieldset>,
  ];
}

/** A settings section: a card with its own icon and title (a plain function, not a component defined inside one). */
function section(id: string, icon: string, title: string, children: (JSX.Element | null | false)[]): JSX.Element {
  return (
    <div class="sect" data-testid={`sect-${id}`}>
      <div class="sect-h">
        <span class="emo"><Emo s={icon} /></span>
        <span>{title}</span>
      </div>
      {children}
    </div>
  );
}
