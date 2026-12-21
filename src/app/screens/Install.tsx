import { useState } from 'preact/hooks';
import { NetworkError, callApi } from '../api';
import { decodeCarerCode, decodeSetupCode, isEditorTestUrl, isServerUrl } from '../config';
import type { Settings } from '../../shared/types';
import { ConsentSheet, useConsentForm } from './Consent';
import { consentOn } from '../flags';
import { privacyText } from './PrivacyOld';
import { overlay } from '../overlay';
import { agree, newConsentId, sendConsent } from '../consent';
import { engine, usage } from '../state';
import type { JSX } from 'preact';
import { storageWorks } from '../storage';
import { iosHomeScreen } from '../statusbar';
import { DateField } from './DateField';
import { localDate } from '../../shared/tz';
import { DEFAULT_FEEDING, type Feeding } from '../../shared/bottle';
import { type BabySex, isNewFamily } from '../../shared/types';
import { Emo } from '../Emo';
import { MOH_VITAMIN_D, VITAMIN_D } from '../sources';
import { sourceLink } from './TummyWindow';

/** What to say when the phone does not keep what the app saves (here and in the banner on every screen). */
export function storageBlocked(): JSX.Element {
  return (
    <>
      הטלפון לא שומר את החיבור, ולכן האפליקציה תבקש את הקוד שוב בכל פתיחה. לתיקון: הגדרות ← אפליקציות ← <bdi>Safari</bdi> ← לכבות ״חסום את כל
      העוגיות״, ואז לפתוח שוב את האפליקציה ולהזין את הקוד.
    </>
  );
}

/** Opened from the home-screen icon (iPhone), or as an installed app elsewhere. */
const installedApp = (): boolean => iosHomeScreen() || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);

export function Install() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [needExec, setNeedExec] = useState(false);
  const [execUrl, setExecUrl] = useState('');
  const [conn, setConn] = useState<{ url: string; key: string; settings: Settings } | null>(null);
  const [me, setMe] = useState('');
  const [names, setNames] = useState<[string, string]>(['', '']);
  const [baby, setBaby] = useState('');
  const [showPrivacy, setShowPrivacy] = useState(false);
  // (F27) a new family's first phone: the baby's sex (no preselection), date of birth (optional) and the feeding kinds
  const [sex, setSex] = useState<BabySex | null>(null);
  const [needSex, setNeedSex] = useState(false); // "מתחילים" was tapped without choosing
  const [birth, setBirth] = useState('');
  const [feeding, setFeeding] = useState<Feeding>(DEFAULT_FEEDING);
  // (consent, owner 17 Dec) each parent and caregiver agrees on their own phone before the log opens
  const consent = useConsentForm();
  const on = consentOn(); // (F34) off: as before the feature, no boxes
  const [carerCode, setCarerCode] = useState<{ url: string; secret: string } | null>(null);

  /** (F29) a permanent caregiver's personal code: the server gives this device its own key and the caregiver's name */
  const joinAsCarer = async (c: { url: string; secret: string }) => {
    setBusy(true);
    try {
      const res = await callApi({ url: c.url, key: '' }, { action: 'join', secret: c.secret });
      if (!res.ok) return setError(res.error === 'invite_invalid' ? 'הקוד כבר לא בתוקף: קוד אישי עובד 24 שעות מרגע שנוצר. אפשר לבקש מההורים קוד חדש.' : 'השרת לא קיבל את הקוד. אפשר לנסות שוב בעוד רגע, ואם השגיאה חוזרת, לבקש מההורים קוד חדש.');
      engine.configure({ url: c.url, key: res.token!, me: res.name!, role: 'carer' }, res.settings!);
      agreed({ url: c.url, me: res.name! });
      void engine.refresh();
    } catch (e) {
      setError(e instanceof NetworkError ? 'אין תגובה מהשרת. כדאי לבדוק את החיבור לאינטרנט ושהקוד הועתק במלואו.' : 'ההצטרפות לא הצליחה. אפשר לנסות שוב, ואם השגיאה חוזרת, לבקש מההורים קוד חדש.');
    } finally {
      setBusy(false);
    }
  };

  /** (consent) this phone's agreement, kept and sent (again at the next opening if there is no network now) */
  const agreed = (who: { url: string; me: string }) => {
    if (!on) return;
    agree(who, consent.usage, newConsentId);
    void sendConsent(who, usage.installId(), (req) => engine.ask(req));
  };

  const connect = async () => {
    setError('');
    const carer = decodeCarerCode(code);
    // (consent) a caregiver agrees first, then joins (the code is used only once it agreed)
    if (carer) return on ? setCarerCode(carer) : void joinAsCarer(carer);
    const decoded = decodeSetupCode(code);
    if (!decoded) return setError('הקוד לא תקין. כדאי להעתיק אותו שוב במלואו, כולל BL1 בהתחלה.');
    let parsed = decoded;
    const override = execUrl.trim();
    if (override) {
      if (!isServerUrl(override) || isEditorTestUrl(override)) return setError('הכתובת צריכה להתחיל ב-https:// ולהסתיים ב-/exec');
      parsed = { ...decoded, url: override };
    } else if (isEditorTestUrl(decoded.url)) {
      setNeedExec(true);
      return setError('הקוד מכיל כתובת בדיקה (שמסתיימת ב-/dev) שעובדת רק בתוך עורך הסקריפט ולא מהטלפון. הריצו שוב את rotateKey אחרי שהגרסה החדשה נפרסה, או הדביקו למטה את כתובת ה-Web app (שמסתיימת ב-/exec) מתוך Deploy ← Manage deployments.');
    }
    setBusy(true);
    try {
      const res = await callApi(parsed, { action: 'settings' });
      if (!res.ok) return setError(res.error === 'unauthorized' ? 'הקוד לא תקין. כדאי להעתיק אותו שוב במלואו, או לבקש קוד חדש ממי ששלח אותו.' : 'השרת לא קיבל את הקוד. אפשר לנסות שוב בעוד רגע, ואם השגיאה חוזרת, לפנות למי ששלח אותו.');
      const settings = res.settings!;
      setConn({ ...parsed, settings });
      // (F27) a new family's fields start empty (no "הורה 1" / "התינוק" to delete first)
      const fresh = isNewFamily(settings);
      setNames(fresh ? ['', ''] : [...settings.parents]);
      setBaby(fresh ? '' : settings.babyName);
      setMe(fresh ? settings.parents[0] : ''); // (F27) the second phone chooses who it is; nothing preselected
    } catch (e) {
      setError(e instanceof NetworkError ? 'אין תגובה מהשרת. כדאי לבדוק את החיבור ושהקוד הועתק במלואו, ואם השגיאה חוזרת, לפנות למי ששלח אותו.' : 'ההתחברות לא הצליחה. אפשר לנסות שוב, ואם השגיאה חוזרת, לפנות למי ששלח את הקוד.');
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    if (!conn) return;
    setError('');
    const [a, b] = [names[0].trim(), names[1].trim()];
    if (!a || !b || a === b || !baby.trim()) return setError('צריך למלא שני שמות שונים להורים ושם לתינוק');
    const fresh = isNewFamily(conn.settings);
    if (!me) return setError('נשאר לבחור של מי הטלפון הזה');
    if (fresh && !sex) {
      document.querySelector('[data-testid="sex-pick"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return setNeedSex(true);
    }
    if (on && !consent.check()) return;
    // "me" follows a renamed parent
    const chosen = me === conn.settings.parents[0] ? a : me === conn.settings.parents[1] ? b : me;
    engine.configure({ url: conn.url, key: conn.key, me: chosen }, conn.settings);
    agreed({ url: conn.url, me: chosen });
    const s = conn.settings;
    if (fresh) {
      // (F27, owner) one save for the whole new family; a bottle kind turned on here is "ללא מדידה" (amounts only in Settings)
      const f: Feeding = { ...feeding, ...(feeding.expressed ? { expressedMeasure: false } : {}), ...(feeding.formula ? { formulaMeasure: false } : {}) };
      engine.dispatch({ action: 'settings', set: { parents: [a, b], babyName: baby.trim(), babySex: sex!, ...(birth ? { babyBirth: birth } : {}), feeding: f } });
    } else if (a !== s.parents[0] || b !== s.parents[1] || baby.trim() !== s.babyName) {
      engine.dispatch({ action: 'settings', set: { parents: [a, b], babyName: baby.trim() } });
    }
    void engine.refresh();
  };

  // (consent) a caregiver's code: who they join, the consent part, then "הצטרפות"
  if (carerCode) {
    return (
      <main class="install" data-testid="carer-consent">
        <div class="welcome">
          <span class="wlogo emo">
            <Emo s="👋" />
          </span>
          <h1>ברוכים הבאים</h1>
          <p>ההורים הזמינו אותך ליומן המשותף של המשפחה. לפני שמתחילים, כמה מילים על הפרטיות.</p>
        </div>
        {consent.view('כדי להצטרף צריך לאשר את הפרטיות והתנאים.')}
        {error && (
          <p class="err" role="alert" data-testid="install-error">
            {error}
          </p>
        )}
        <button type="button" class="primary" data-testid="carer-join" disabled={busy} onClick={() => consent.check() && void joinAsCarer(carerCode)}>
          {busy ? 'מתחבר…' : 'הצטרפות'}
        </button>
        <button type="button" class="linklike" data-testid="carer-back" onClick={() => (setCarerCode(null), setError(''))}>
          חזרה
        </button>
      </main>
    );
  }

  if (!conn) {
    return (
      <main class="install" data-testid="install">
        <div class="welcome">
          <span class="wlogo emo"><Emo s="👶" /></span>
          <h1>ברוכים הבאים</h1>
          <p>יומן משותף לשני ההורים: האכלות, חיתולים, שינה ותרופות, בלחיצה אחת מכל טלפון.</p>
        </div>
        <p class="steps">שלב 1 מתוך 2 · חיבור</p>
        <p>
          הדביקו כאן את קוד ההתקנה שקיבלתם (מתחיל ב-<bdi>BL1</bdi>).
        </p>
        {!storageWorks() && (
          <p class="err" role="alert" data-testid="install-storage">
            {storageBlocked()}
          </p>
        )}
        {/* (owner) a family entered the code only in the browser: the home-screen app keeps its own, separate storage */}
        {!installedApp() && (
          <p class="muted" data-testid="install-hint">
            הוספתם את האפליקציה למסך הבית? פתחו אותה מהאייקון והזינו את הקוד שם: היא שומרת את החיבור בנפרד מהדפדפן.
          </p>
        )}
        <textarea data-testid="setup-code" rows={5} value={code} placeholder="BL1...." onInput={(e) => setCode((e.target as HTMLTextAreaElement).value)} />
        {needExec && (
          <>
            <label class="fl">כתובת ה-Web app (מסתיימת ב-/exec)</label>
            <input data-testid="exec-url" dir="ltr" value={execUrl} placeholder="https://script.google.com/macros/s/…/exec" onInput={(e) => setExecUrl((e.target as HTMLInputElement).value)} />
          </>
        )}
        {error && (
          <p class="err" role="alert" data-testid="install-error">
            {error}
          </p>
        )}
        <button type="button" class="primary" data-testid="connect" disabled={busy || !code.trim()} onClick={() => void connect()}>
          {busy ? 'מתחבר…' : 'התחברות'}
        </button>
        <button type="button" class="linklike" data-testid="install-privacy" onClick={() => setShowPrivacy(!showPrivacy)}>
          פרטיות ותנאים
        </button>
        {showPrivacy && on && <ConsentSheet show="sum" close={() => setShowPrivacy(false)} />}
        {showPrivacy &&
          !on &&
          overlay(
            <div class="sheet-backdrop" data-testid="privacy-sheet" onClick={(e) => e.target === e.currentTarget && setShowPrivacy(false)}>
              <div class="sheet" role="dialog" aria-modal="true" aria-label="פרטיות ותנאים">
                <h2>פרטיות ותנאים</h2>
                {privacyText()}
                <div class="actions">
                  <button type="button" class="primary" data-testid="privacy-close" onClick={() => setShowPrivacy(false)}>
                    סגירה
                  </button>
                </div>
              </div>
            </div>,
          )}
      </main>
    );
  }

  const errLine = error && <p class="err" role="alert" data-testid="install-error">{error}</p>;
  const meChips = (
    <div class="chips" role="radiogroup">
      {conn.settings.parents.map((p, i) => (
        <button type="button" key={p} class={`chip ${me === p ? 'on' : ''}`} data-testid={`me-${i + 1}`} onClick={() => setMe(p)}>
          {names[i] || (isNewFamily(conn.settings) ? `הורה ${i + 1}` : p)}
        </button>
      ))}
    </div>
  );

  // (F27) the second phone: the family is set up already, so it only says who this phone is
  if (!isNewFamily(conn.settings)) {
    return (
      <main class="install" data-testid="install-step2">
        <p class="steps">שלב 2 מתוך 2 · מי אתם</p>
        <div class="welcome">
          <span class="wlogo emo"><Emo s="👋" /></span>
          <h1>ברוכים הבאים</h1>
          <p>
            <bdi>{conn.settings.babyName}</bdi> כבר ביומן: ההורה השני הגדיר את המשפחה. נשאר רק לבחור מי אתם.
          </p>
        </div>
        <div class="sect t-fam">
          <div class="sect-h">
            <span class="emo"><Emo s="👤" /></span>
            <span>מי אני בטלפון הזה?</span>
          </div>
          {meChips}
        </div>
        <p class="muted">שמות, האכלה ותרופות אפשר לשנות בכל שלב בהגדרות.</p>
        {on && consent.view('כדי להתחיל צריך לאשר את הפרטיות והתנאים.')}
        {errLine}
        <button type="button" class="primary" data-testid="finish" onClick={finish}>
          מתחילים
        </button>
      </main>
    );
  }

  const feedRow = (k: 'breast' | 'expressed' | 'formula', label: string) => {
    const on = feeding[k];
    const last = on && (['breast', 'expressed', 'formula'] as const).filter((x) => feeding[x]).length === 1;
    return (
      <button type="button" class="prow" role="switch" aria-checked={on} data-testid={`ob-feeding-${k}`} disabled={last} onClick={() => setFeeding({ ...feeding, [k]: !on })}>
        <span class="t">
          <b>{label}</b>
        </span>
        <span class={`sw ${on ? 'on' : ''}`} />
      </button>
    );
  };
  const anyBottle = feeding.expressed || feeding.formula;

  return (
    <main class="install" data-testid="install-step2">
      <p class="steps">שלב 2 מתוך 2 · היכרות</p>
      <div class="welcome">
        <span class="wlogo emo"><Emo s="👋" /></span>
        <h1>נעים להכיר</h1>
        <p>כמה פרטים קצרים ומתחילים. הכול אפשר לשנות אחר כך בהגדרות.</p>
      </div>

      <div class="sect t-fam">
        <div class="sect-h">
          <span class="emo"><Emo s="👤" /></span>
          <span>ההורים</span>
        </div>
        <label class="fl">הורה 1</label>
        <input data-testid="name-1" value={names[0]} maxLength={20} placeholder="שם" onInput={(e) => setNames([(e.target as HTMLInputElement).value, names[1]])} />
        <label class="fl">הורה 2</label>
        <input data-testid="name-2" value={names[1]} maxLength={20} placeholder="שם" onInput={(e) => setNames([names[0], (e.target as HTMLInputElement).value])} />
        <label class="fl">מי אני בטלפון הזה?</label>
        {meChips}
      </div>

      <div class="sect t-sleep">
        <div class="sect-h">
          <span class="emo"><Emo s="👶" /></span>
          <span>התינוק/ת</span>
        </div>
        <label class="fl">שם</label>
        <input data-testid="name-baby" value={baby} maxLength={40} placeholder="שם או כינוי" onInput={(e) => setBaby((e.target as HTMLInputElement).value)} />
        <label class="fl">בן או בת?</label>
        <div class={`chips ${needSex ? 'need' : ''}`} role="radiogroup" aria-label="בן או בת" data-testid="sex-pick">
          {(
            [
              ['boy', 'בן'],
              ['girl', 'בת'],
            ] as const
          ).map(([id, label]) => (
            <button type="button" key={id} role="radio" aria-checked={sex === id} class={`chip ${sex === id ? 'on' : ''}`} data-testid={`ob-sex-${id}`} onClick={() => { setSex(id); setNeedSex(false); }}>
              {label}
            </button>
          ))}
        </div>
        {needSex ? (
          <p class="err" role="alert" data-testid="sex-need">
            רק עוד דבר אחד: בן או בת? כך נדע איך לכתוב (ער או ערה).
          </p>
        ) : (
          <small class="muted">כדי שנכתוב נכון: ער או ערה, התעורר או התעוררה.</small>
        )}
        <label class="fl">תאריך לידה (לא חובה)</label>
        <DateField testId="ob-birth" value={birth} max={localDate(Date.now())} placeholder="לבחירת תאריך" onChange={setBirth} />
        <small class="muted">לגיל ביומן ולמעקב אחרי ויטמין D בשנה הראשונה.</small>
      </div>

      <div class="sect t-feed">
        <div class="sect-h">
          <span class="emo"><Emo s="🍼" /></span>
          <span>האכלה</span>
        </div>
        {feedRow('breast', 'הנקה')}
        {feedRow('expressed', 'בקבוק חלב שאוב')}
        {feedRow('formula', 'בקבוק תמ״ל')}
        <p class="muted" data-testid="ob-feeding-note">
          {anyBottle
            ? 'בקבוק נרשם בלי כמות. בהגדרות, תחת ״האכלה״, אפשר להגדיר כמות ברירת מחדל ולשנות את הבחירה בכל שלב.'
            : 'אפשר לשנות את הבחירה בכל שלב בהגדרות, תחת ״האכלה״.'}
        </p>
      </div>

      <div class="sect t-meds">
        <div class="sect-h">
          <span class="emo"><Emo s="💊" v="supplements" /></span>
          <span>ויטמין D</span>
        </div>
        <p class="note">
          {VITAMIN_D.text}, ולכן הוא כבר ביומן במעקב. בהגדרות, תחת ״תרופות״, אפשר לשנות אותו, להפסיק את המעקב אחריו ולהוסיף תוספים
          ותרופות אחרים.
        </p>
        {sourceLink(MOH_VITAMIN_D, 'vitd-source')}
      </div>

      <div class="sect t-tummy">
        <div class="sect-h">
          <span class="emo"><Emo s="🦭" /></span>
          <span>זמן בטן ופעילות</span>
        </div>
        <p class="note">רוצים לעקוב גם אחרי זמן הבטן והפעילות של התינוק/ת? אפשר להפעיל את זה בכל שלב בהגדרות, תחת ״פעילות״.</p>
      </div>

      {on && consent.view('כדי להתחיל צריך לאשר את הפרטיות והתנאים.')}
      {errLine}
      <button type="button" class="primary" data-testid="finish" onClick={finish}>
        מתחילים
      </button>
    </main>
  );
}
