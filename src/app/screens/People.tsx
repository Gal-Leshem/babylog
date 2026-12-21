import { useEffect, useRef, useState } from 'preact/hooks';
import { NetworkError } from '../api';
import { encodeCarerCode, encodeSitterLink } from '../config';
import { engine, useEngine } from '../state';
import { overlay } from '../overlay';
import { Emo } from '../Emo';
import { dayName } from '../labels';
import { babyCalled } from '../words';
import { addDays, localDate } from '../../shared/tz';
import { CARERS_MAX, NAME_MAX, SITTERS_MAX, type PersonRow, carerDefaultName, cleanName, sitterDefaultName } from '../../shared/people';
import type { ApiResponse } from '../../shared/protocol';

/**
 * (F29 stage 1, owner 12 Dec 2026; titled "מטפלים ובייביסיטר" since 14 Dec, before "בני המשפחה") under "אני והמשפחה": the permanent caregivers, one row per person. A parent
 * adds one (a personal code), gives it a code for one more device, renames or removes it; a caregiver sees the list only.
 * Shown only when the server answers `people` (a server a version behind: nothing, as before). Spec: `docs/F29_SPEC.md`.
 */

type Win =
  | { kind: 'add'; name: string }
  | { kind: 'addSitter'; name: string }
  | { kind: 'code'; name: string; code: string; until: string }
  | { kind: 'link'; name: string; link: string; until: string }
  | { kind: 'revoke'; row: PersonRow }
  | { kind: 'rename'; row: PersonRow; name: string }
  | { kind: 'remove'; row: PersonRow };

/** "היום ב-14:30" / "מחר ב-14:30" / the day's heading */
export function untilText(local: string, today: string): string {
  const day = local.slice(0, 10);
  const name = day === today ? 'היום' : day === addDays(today, 1) ? 'מחר' : dayName(day, today);
  return `${name} ב-${local.slice(11)}`;
}

const devicesText = (n: number): string => (n === 1 ? 'מכשיר אחד מחובר' : `${n} מכשירים מחוברים`);

function refusal(r: Extract<ApiResponse, { ok: false }>): string {
  if (r.error === 'name_taken') return 'זה השם של אחד ההורים. צריך לבחור שם אחר.';
  if (r.error === 'too_many') return `כבר יש ${CARERS_MAX === 2 ? 'שני' : CARERS_MAX} מטפלים קבועים.`;
  if (r.error === 'forbidden') return 'רק ההורים יכולים לעשות את זה.';
  if (r.error === 'not_found') return 'המטפל כבר לא ברשימה.';
  return 'השרת לא קיבל את הבקשה. אפשר לנסות שוב בעוד רגע.';
}

/** (stage 2) The message a babysitter's "שיתוף" sends: the link itself, which opens in the browser (owner, 12 Dec). */
export const sitterMessage = (baby: string, link: string, until: string): string =>
  `הוזמנת לתעד את השגרה של ${baby}. הקישור נפתח בדפדפן, בלי התקנה, ובתוקף עד ${until}:\n${link}`;

/** The message "שיתוף" sends: the app's address, the steps and the code (owner, 12 Dec); (owner, 14 Dec) the 24 hours are
 * said as the time the code expires with what to do then, and the joining as permanent: "הקוד בתוקף" read as if the caregiver
 * were temporary, and "צריך להתחבר עד" as pushy (owner, 14 Dec). */
export function inviteMessage(baby: string, appUrl: string, code: string, until: string): string {
  return [
    `הוזמנת להצטרף ליומן של ${baby}.`,
    `כדי להתחבר: פותחים את הקישור ${appUrl} , מוסיפים את האפליקציה למסך הבית, פותחים אותה מהאייקון ומדביקים את הקוד הזה:`,
    code,
    `(הקוד יפוג ${until}. אם החיבור לא הושלם עד אז, אפשר לבקש מההורים קוד חדש. אחרי שמתחברים, החיבור קבוע.)`,
  ].join('\n');
}

export function People() {
  const st = useEngine();
  const cfg = engine.getConfig();
  const parent = cfg?.role !== 'carer';
  const me = cfg?.me ?? '';
  const [rows, setRows] = useState<PersonRow[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [win, setWin] = useState<Win | null>(null);
  const [copied, setCopied] = useState(false);
  const live = useRef(true);
  const today = localDate(Date.now());
  const baby = babyCalled(st.settings.babyName, st.settings.babySex);

  useEffect(() => {
    live.current = true;
    engine.ask({ action: 'people' }).then(
      (r) => {
        if (!live.current) return;
        if (r.ok) setRows(r.people ?? []);
        else if (r.error === 'unknown_action') setHidden(true); // the server is a version behind: no card
        else setMsg('רשימת המטפלים לא נטענה.');
      },
      (e: unknown) => live.current && setMsg(e instanceof NetworkError ? 'רשימת המטפלים לא נטענה: אין חיבור לשרת.' : 'רשימת המטפלים לא נטענה.'),
    );
    return () => {
      live.current = false;
    };
  }, []);

  if (hidden) return null;

  /** One change (a parent's): the list comes back with the answer; the names reach every phone with the next check. */
  const change = async (req: Parameters<typeof engine.ask>[0]): Promise<ApiResponse | null> => {
    setBusy(true);
    setMsg('');
    try {
      const r = await engine.ask(req);
      if (!live.current) return null;
      if (r.ok) {
        setRows(r.people ?? []);
        void engine.refresh();
      } else setMsg(refusal(r));
      return r;
    } catch (e) {
      if (live.current) setMsg(e instanceof NetworkError ? 'אין חיבור לשרת. אפשר לנסות שוב בעוד רגע.' : 'הפעולה לא הושלמה. אפשר לנסות שוב בעוד רגע.');
      return null;
    } finally {
      if (live.current) setBusy(false);
    }
  };

  const showCode = (r: ApiResponse | null, name: string) => {
    if (!r?.ok || !r.code || !cfg) return;
    const until = r.people?.find((p) => p.name === cleanName(name))?.inviteUntil ?? '';
    setCopied(false);
    setWin({ kind: 'code', name, code: encodeCarerCode(cfg.url, r.code), until: until ? untilText(until, today) : '' });
  };

  /** (stage 2) a babysitter's link, new or made again ("העתקת הקישור" before it was opened) */
  const showLink = (r: ApiResponse | null, name: string) => {
    if (!r?.ok || !r.code || !cfg) return;
    const ends = r.people?.find((p) => p.role === 'sitter' && p.name === cleanName(name) && p.inviteUntil)?.ends ?? '';
    setCopied(false);
    setWin({ kind: 'link', name, link: encodeSitterLink(appUrl, cfg.url, r.code), until: ends ? untilText(ends, today) : '' });
  };
  const taken = (n: string) => [...st.settings.parents, ...(st.settings.carers ?? []), ...(rows ?? []).map((p) => p.name), ...Object.keys(st.settings.renamed ?? {})].includes(n);
  const openAdd = () => setWin({ kind: 'add', name: carerDefaultName(taken) });
  const carers = (rows ?? []).filter((p) => p.role !== 'sitter');
  const sitters = (rows ?? []).filter((p) => p.role === 'sitter');
  const openAddSitter = () => setWin({ kind: 'addSitter', name: sitterDefaultName((n) => sitters.some((p) => p.name === n)) });

  const appUrl = typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}`;
  const share = async (w: Extract<Win, { kind: 'code' | 'link' }>, how: 'share' | 'copy') => {
    const text = w.kind === 'link' ? sitterMessage(baby, w.link, w.until) : inviteMessage(baby, appUrl, w.code, w.until);
    try {
      if (how === 'share' && typeof navigator.share === 'function') return void (await navigator.share({ text }));
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      /* the share sheet was closed, or copying is not allowed here: nothing to say */
    }
  };

  const sheetView = (): preact.ComponentChildren => {
    if (!win) return null;
    if (win.kind === 'remove') {
      const n = win.row.devices;
      return (
        <div class="sheet-backdrop confirm" data-testid="people-remove" onClick={(e) => e.target === e.currentTarget && setWin(null)}>
          <div class="sheet" role="alertdialog" aria-modal="true" aria-label="הסרה">
            <h2>
              להסיר את <bdi>{win.row.name}</bdi>?
            </h2>
            {n > 0 && (
              <p>
                {n === 1 ? 'המכשיר' : n === 2 ? 'שני המכשירים' : `${n} המכשירים`} של <bdi>{win.row.name}</bdi> {n === 1 ? 'יתנותק' : 'יתנותקו'} מיד.
              </p>
            )}
            <p class="muted">
              הרישומים של <bdi>{win.row.name}</bdi> יישארו ביומן.
            </p>
            <div class="actions">
              <button
                type="button"
                class="danger"
                data-testid="people-remove-yes"
                disabled={busy}
                onClick={async () => {
                  const r = await change({ action: 'peopleRemove', id: win.row.id });
                  if (r?.ok) setWin(null);
                }}
              >
                הסרה
              </button>
              <button type="button" onClick={() => setWin(null)}>
                ביטול
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (win.kind === 'revoke') {
      return (
        <div class="sheet-backdrop confirm" data-testid="people-revoke" onClick={(e) => e.target === e.currentTarget && setWin(null)}>
          <div class="sheet" role="alertdialog" aria-modal="true" aria-label="ביטול הגישה">
            <h2>
              לבטל את הגישה של <bdi>{win.row.name}</bdi>?
            </h2>
            <p>הגישה תסתיים מיד, גם אם הקישור כבר נפתח.</p>
            <p class="muted">
              הרישומים של <bdi>{win.row.name}</bdi> יישארו ביומן.
            </p>
            <div class="actions">
              <button
                type="button"
                class="danger"
                data-testid="people-revoke-yes"
                disabled={busy}
                onClick={async () => {
                  const r = await change({ action: 'peopleRemove', id: win.row.id });
                  if (r?.ok) setWin(null);
                }}
              >
                ביטול הגישה
              </button>
              <button type="button" onClick={() => setWin(null)}>
                חזרה
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (win.kind === 'link') {
      return (
        <div class="sheet-backdrop" data-testid="people-link" onClick={(e) => e.target === e.currentTarget && setWin(null)}>
          <div class="sheet" role="dialog" aria-modal="true" aria-label="הקישור">
            <h2>
              הקישור של <bdi>{win.name}</bdi> מוכן
            </h2>
            <div class="codebox" data-testid="people-link-text">
              {win.link}
            </div>
            <p class="muted">
              בלחיצה על ״שיתוף״ נשלחת הודעה עם הקישור והסבר קצר. הקישור נפתח בדפדפן, בלי התקנה, במכשיר אחד בלבד. הגישה בתוקף עד {win.until}.
            </p>
            {copied && (
              <p class="muted" role="status" data-testid="people-copied">
                ההודעה הועתקה.
              </p>
            )}
            <div class="actions">
              <button type="button" class="primary" data-testid="people-share" onClick={() => void share(win, 'share')}>
                שיתוף
              </button>
              <button type="button" data-testid="people-copy" onClick={() => void share(win, 'copy')}>
                העתקה
              </button>
              <button type="button" data-testid="people-close" onClick={() => setWin(null)}>
                סגירה
              </button>
            </div>
          </div>
        </div>
      );
    }
    if (win.kind === 'code') {
      return (
        <div class="sheet-backdrop" data-testid="people-code" onClick={(e) => e.target === e.currentTarget && setWin(null)}>
          <div class="sheet" role="dialog" aria-modal="true" aria-label="הקוד">
            <h2>
              הקוד של <bdi>{win.name}</bdi> מוכן
            </h2>
            <div class="codebox" data-testid="people-code-text">
              {win.code}
            </div>
            <p class="muted">
              אפשר לשלוח את הקוד ל<bdi>{win.name}</bdi>. מדביקים אותו בהתקנה, כמו את קוד המשפחה, ואפשר להשתמש בו בכל המכשירים של <bdi>{win.name}</bdi>.{' '}
              אחרי שמתחברים, החיבור קבוע. <b data-testid="people-join-by">הקוד יפוג {win.until}.</b> אם לא הספיקו להתחבר עד אז, אפשר ליצור קוד חדש בהגדרות, במסך ״אני והמשפחה״.
            </p>
            {copied && (
              <p class="muted" role="status" data-testid="people-copied">
                ההודעה הועתקה.
              </p>
            )}
            <div class="actions">
              <button type="button" class="primary" data-testid="people-share" onClick={() => void share(win, 'share')}>
                שיתוף
              </button>
              <button type="button" data-testid="people-copy" onClick={() => void share(win, 'copy')}>
                העתקה
              </button>
              <button type="button" data-testid="people-close" onClick={() => setWin(null)}>
                סגירה
              </button>
            </div>
          </div>
        </div>
      );
    }
    const adding = win.kind === 'add';
    const sitterAdd = win.kind === 'addSitter';
    const submit = async () => {
      const name = win.name.trim();
      if (!name) return setMsg('צריך שם.');
      if (sitterAdd) showLink(await change({ action: 'peopleInvite', role: 'sitter', name }), name);
      else if (adding) showCode(await change({ action: 'peopleInvite', name }), name);
      else {
        const r = await change({ action: 'peopleRename', id: win.row.id, name });
        if (r?.ok) setWin(null);
      }
    };
    return (
      <div class="sheet-backdrop" data-testid={sitterAdd ? 'people-add-sitter' : adding ? 'people-add' : 'people-rename'} onClick={(e) => e.target === e.currentTarget && setWin(null)}>
        <div class="sheet" role="dialog" aria-modal="true" aria-label={sitterAdd ? 'הזמנת בייביסיטר' : adding ? 'הוספת מטפל קבוע' : 'שינוי שם'}>
          <h2>{sitterAdd ? 'הזמנת בייביסיטר' : adding ? 'הוספת מטפל קבוע' : 'שינוי שם'}</h2>
          <label class="fl" for="people-name">
            השם (יופיע ליד כל רישום)
          </label>
          <input id="people-name" class="pname" data-testid="people-name" value={win.name} maxLength={NAME_MAX} onInput={(e) => setWin({ ...win, name: (e.target as HTMLInputElement).value })} />
          {sitterAdd && <p class="muted">הקישור נפתח בדפדפן, בלי התקנה ובלי קוד, ועובד במכשיר אחד בלבד. הגישה בתוקף ל-24 שעות מרגע יצירת הקישור, גם אם עוד לא פתחו אותו. אפשר לבטל אותה בכל שלב.</p>}
          {adding && (
            <p class="muted">
              מטפל קבוע רושם ורואה את היומן כמו ההורים, ונשאר מחובר עד שמסירים אותו. בלחיצה על ״יצירת קוד״ יופיע קוד אישי ל<bdi>{win.name.trim() || 'מטפל'}</bdi>, שמדביקים בהתקנה כמו את קוד המשפחה.
            </p>
          )}
          {msg && (
            <p class="err" role="alert" data-testid="people-msg">
              {msg}
            </p>
          )}
          <div class="actions">
            <button type="button" class="primary" data-testid="people-submit" disabled={busy} onClick={() => void submit()}>
              {sitterAdd ? 'יצירת קישור' : adding ? 'יצירת קוד' : 'שמירה'}
            </button>
            <button type="button" onClick={() => (setWin(null), setMsg(''))}>
              ביטול
            </button>
          </div>
        </div>
      </div>
    );
  };

  const b = (label: string, testId: string, onClick: () => void, danger = false) => (
    <button type="button" key={testId} class={danger ? 'danger' : undefined} data-testid={testId} disabled={busy} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div class="sect" data-testid="sect-people">
      <div class="sect-h">
        <span class="emo">
          <Emo s="👶" v="carers" />
        </span>
        <span>מטפלים ובייביסיטר</span>
      </div>
      <ul class="muted pnote plist">
        <li>הורים מתחברים עם קוד המשפחה שקיבלו בהתקנה הראשונה.</li>
        <li>אפשר להוסיף מטפלים קבועים, כמו סבתא או מטפלת. הם מתחברים עם קוד אישי, בדיוק כמו ההורים, ונשארים מחוברים עד שמסירים אותם.</li>
        <li>אפשר להזמין בייביסיטר לגישה זמנית ומוגבלת: הוספת רישומים במשך 24 שעות.</li>
      </ul>
      <h3>מטפלים קבועים (עד שניים)</h3>
      {rows === null && !msg && <p class="muted">טוען…</p>}
      {rows !== null && carers.length === 0 && <p class="muted pnote">עדיין אין מטפלים קבועים.</p>}
      <ul class="medlist">
        {carers.map((p) => {
          const code = p.inviteUntil ? `הקוד בתוקף עד ${untilText(p.inviteUntil, today)}` : '';
          const line =
            p.devices > 0
              ? [devicesText(p.devices) + (p.name === me ? ', כולל המכשיר הזה' : ''), parent && code ? code : ''].filter(Boolean).join(' · ')
              : ['עדיין אין מכשיר מחובר', parent ? code || 'הקוד כבר לא בתוקף' : ''].filter(Boolean).join(' · ');
          return (
            <li class="med pp" key={p.id} data-testid="person-row">
              <div class="mt">
                <bdi>{p.name}</bdi>
              </div>
              <div class="ms" data-testid="person-line">
                {line}
              </div>
              {parent && (
                <div class="pacts">
                  {p.devices > 0
                    ? [
                        b('קוד למכשיר נוסף', 'person-new-code', async () => showCode(await change({ action: 'peopleNewCode', id: p.id }), p.name)),
                        b('שינוי שם', 'person-rename', () => (setMsg(''), setWin({ kind: 'rename', row: p, name: p.name }))),
                        b('הסרה', 'person-remove', () => (setMsg(''), setWin({ kind: 'remove', row: p })), true),
                      ]
                    : [
                        b('קוד חדש', 'person-new-code', async () => showCode(await change({ action: 'peopleNewCode', id: p.id }), p.name)),
                        b('ביטול הקוד', 'person-cancel', () => void change({ action: 'peopleRemove', id: p.id }), true),
                      ]}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!parent && <p class="muted pnote">רק ההורים יכולים להוסיף מטפלים, לשנות את שמם או להסיר אותם.</p>}
      {parent && rows !== null && carers.length < CARERS_MAX && (
        <div class="actions">
          <button type="button" class="primary" data-testid="people-add-open" disabled={busy} onClick={() => (setMsg(''), openAdd())}>
            הוספת מטפל קבוע
          </button>
        </div>
      )}
      {rows !== null && (
        <>
          <h3>בייביסיטר (עד שניים בו-זמנית)</h3>
          <ul class="medlist">
            {sitters.map((p) => {
              const until = p.ends ? untilText(p.ends, today) : '';
              const opened = p.devices > 0;
              return (
                <li class="med pp" key={p.id} data-testid="sitter-row">
                  <div class="mt">
                    <bdi>{p.name}</bdi>
                  </div>
                  <div class="ms" data-testid="sitter-line">
                    {opened ? `הקישור נפתח · הגישה בתוקף עד ${until}` : `הקישור עוד לא נפתח · בתוקף עד ${until}`}
                  </div>
                  <div class="pacts">
                    {!opened && b('העתקת הקישור', 'sitter-link', async () => showLink(await change({ action: 'peopleNewCode', id: p.id }), p.name))}
                    {b('ביטול הגישה', 'sitter-revoke', () => (setMsg(''), setWin({ kind: 'revoke', row: p })), true)}
                  </div>
                </li>
              );
            })}
          </ul>
          {sitters.length < SITTERS_MAX ? (
            <div class="actions">
              <button type="button" class="primary" data-testid="sitter-add-open" disabled={busy} onClick={() => (setMsg(''), openAddSitter())}>
                הזמנת בייביסיטר
              </button>
            </div>
          ) : (
            <p class="muted pnote" data-testid="sitters-full">
              כבר יש שני בייביסיטרים עם גישה. כדי להזמין עוד אחד, צריך קודם לבטל גישה.
            </p>
          )}
        </>
      )}
      {msg && !win && (
        <p class="err" role="alert" data-testid="people-msg">
          {msg}
        </p>
      )}
      {overlay(sheetView())}
    </div>
  );
}
