import { useState } from 'preact/hooks';
import { Emo } from '../Emo';
import { overlay } from '../overlay';
import { CONTROLLER, WHERE } from '../privacyDoc';
import { PrivacyDoc, PrivacySummary } from './Privacy';

/**
 * (consent, owner 17-20 Dec 2026) The consent part: three lines that stand out (where it is kept, who sees it, what reaches
 * the app's maker), the summary and the full text a tap away, a required box and the usage box (checked by default, owner
 * 20 Dec). Used in the first-run screen (a new family and a joining parent), before a caregiver joins, and in the one-time
 * window for everyone already connected.
 */
export function ConsentSect(p: { agree: boolean; usage: boolean; need: boolean; setAgree: (v: boolean) => void; setUsage: (v: boolean) => void; open: (v: 'sum' | 'doc') => void }) {
  const owner = WHERE === 'owner';
  return (
    <div class="sect t-other consent" data-testid="consent">
      <div class="sect-h">
        <span class="emo">
          <Emo s="📋" v="privacy" />
        </span>
        <span>פרטיות ותנאים</span>
      </div>
      <ul class="pbul">
        <li>{owner ? `היומן נשמר בגיליון Google בחשבון של ${CONTROLLER}, גם בשרתים מחוץ לישראל.` : 'היומן נשמר בגיליון Google שלכם, גם בשרתים מחוץ לישראל.'}</li>
        <li>{owner ? `רואים אותו ההורים, המטפלים שנוספו, בייביסיטר ל-48 שעות, ו${CONTROLLER} כבעל החשבון.` : `רואים אותו ההורים, המטפלים שנוספו, בייביסיטר ל-48 שעות, ו${CONTROLLER}, שמפעיל את השרת.`}</li>
        <li>משוב שתכתבו מגיע אליו. אין פרסומות, ושום דבר לא נמכר.</li>
      </ul>
      <div class="plinks">
        <button type="button" data-testid="consent-sum" onClick={() => p.open('sum')}>
          בקצרה
        </button>
        <button type="button" data-testid="consent-doc" onClick={() => p.open('doc')}>
          הנוסח המלא
        </button>
      </div>
      <label class={`ck ${p.need ? 'need' : ''}`}>
        <input type="checkbox" data-testid="consent-agree" checked={p.agree} onChange={(e) => p.setAgree((e.target as HTMLInputElement).checked)} />
        <span>
          <b>קראתי ואישרתי את הפרטיות והתנאים</b>
          <small>חובה כדי להשתמש ביומן.</small>
        </span>
      </label>
      <label class="ck">
        <input type="checkbox" data-testid="consent-usage" checked={p.usage} onChange={(e) => p.setUsage((e.target as HTMLInputElement).checked)} />
        <span>
          <b>לשלוח ל{CONTROLLER} ספירות שימוש</b>
          <small>כמה פעמים נפתח כל מסך ונעשתה כל פעולה, מספרים בלבד. לא חובה: אפשר להוריד את הסימון או לכבות בהגדרות.</small>
        </span>
      </label>
    </div>
  );
}

/** The summary or the full text in a window over the consent part (the summary's button leads on to the full text). */
export function ConsentSheet({ show: first, close }: { show: 'sum' | 'doc'; close: () => void }) {
  const [show, setShow] = useState(first);
  return overlay(
    <div class="sheet-backdrop" data-testid="privacy-sheet" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="פרטיות ותנאים">
        <h2>{show === 'sum' ? 'פרטיות ותנאים' : 'פרטיות ותנאי שימוש'}</h2>
        {show === 'sum' ? <PrivacySummary onFull={() => setShow('doc')} /> : <PrivacyDoc />}
        <div class="actions">
          <button type="button" class="primary" data-testid="privacy-close" onClick={close}>
            סגירה
          </button>
        </div>
      </div>
    </div>,
  );
}

/** The consent part's state, shared by every place that shows it. */
export function useConsentForm() {
  const [agree, setAgree] = useState(false);
  const [usage, setUsage] = useState(true); // (owner, 20 Dec) checked by default
  const [need, setNeed] = useState(false);
  const [sheet, setSheet] = useState<'sum' | 'doc' | null>(null);
  const view = (needText: string) => (
    <>
      <ConsentSect agree={agree} usage={usage} need={need} setAgree={(v) => (setAgree(v), setNeed(false))} setUsage={setUsage} open={setSheet} />
      {need && (
        <p class="err" role="alert" data-testid="consent-need">
          {needText}
        </p>
      )}
      {sheet && <ConsentSheet show={sheet} close={() => setSheet(null)} />}
    </>
  );
  /** true when the required box is ticked; otherwise marks it and says so */
  const check = (): boolean => {
    if (!agree) {
      setNeed(true);
      document.querySelector('[data-testid="consent"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return agree;
  };
  return { usage, view, check };
}

/**
 * Everyone already connected (the owner's family included) agrees once, on each phone, before going on; also after a
 * material change raises the page's version. No "not now" (owner, 20 Dec): without an agreement there is no log.
 */
export function ConsentAgain({ onDone }: { onDone: (usage: boolean) => void }) {
  const f = useConsentForm();
  return overlay(
    <div class="sheet-backdrop" data-testid="consent-again">
      <div class="sheet" role="dialog" aria-modal="true" aria-label="פרטיות ותנאים">
        <h2>הפרטיות והתנאים עודכנו</h2>
        <p class="note">כתבנו מחדש איפה נשמר היומן, מי רואה אותו ומה הזכויות שלכם. נשאר רק לאשר פעם אחת, בכל מכשיר.</p>
        {f.view('כדי להמשיך צריך לאשר את הפרטיות והתנאים.')}
        <div class="actions">
          <button type="button" class="primary consent-ok" data-testid="consent-ok" onClick={() => f.check() && onDone(f.usage)}>
            אישור
          </button>
        </div>
      </div>
    </div>,
  );
}
