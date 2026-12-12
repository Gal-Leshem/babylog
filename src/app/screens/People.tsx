import { useEffect, useRef, useState } from 'preact/hooks';
import { NetworkError } from '../api';
import { encodeCarerCode } from '../config';
import { engine, useEngine } from '../state';
import { overlay } from '../overlay';
import { Emo } from '../Emo';
import { dayName } from '../labels';
import { babyCalled } from '../words';
import { addDays, localDate } from '../../shared/tz';
import { CARERS_MAX, NAME_MAX, type PersonRow, carerDefaultName } from '../../shared/people';
import type { ApiResponse } from '../../shared/protocol';

/**
 * (F29 stage 1, owner 12 Dec 2026) "בני המשפחה" under "אני והמשפחה": the permanent caregivers, one row per person. A parent
 * adds one (a personal code), gives it a code for one more device, renames or removes it; a caregiver sees the list only.
 * Shown only when the server answers `people` (a server a version behind: nothing, as before). Spec: `docs/F29_SPEC.md`.
 */

type Win =
  | { kind: 'add'; name: string }
  | { kind: 'code'; name: string; code: string; until: string }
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
  if (r.error === 'name_taken') return 'השם הזה כבר בשימוש ביומן (או היה בשימוש). בחרו שם אחר.';
  if (r.error === 'too_many') return `כבר יש ${CARERS_MAX === 2 ? 'שני' : CARERS_MAX} מטפלים קבועים.`;
  if (r.error === 'forbidden') return 'רק ההורים יכולים לעשות את זה.';
  if (r.error === 'not_found') return 'המטפל כבר לא ברשימה.';
  return 'השרת סירב. נסו שוב.';
}

/** The message "שיתוף" sends: the app's address, the steps and the code (owner, 12 Dec). */
export function inviteMessage(baby: string, appUrl: string, code: string, until: string): string {
  return [
    `הוזמנת להצטרף ליומן של ${baby}.`,
    `כדי להתחבר: פותחים את הקישור ${appUrl} , מוסיפים את האפליקציה למסך הבית, פותחים אותה מהאייקון ומדביקים את הקוד הזה:`,
    code,
    `(הקוד בתוקף עד ${until})`,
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
      if (live.current) setMsg(e instanceof NetworkError ? 'אין חיבור לשרת. נסו שוב.' : 'שגיאה לא צפויה');
      return null;
    } finally {
      if (live.current) setBusy(false);
    }
  };

  const showCode = (r: ApiResponse | null, name: string) => {
    if (!r?.ok || !r.code || !cfg) return;
    const until = r.people?.find((p) => p.name === name)?.inviteUntil ?? '';
    setCopied(false);
    setWin({ kind: 'code', name, code: encodeCarerCode(cfg.url, r.code), until: until ? untilText(until, today) : '' });
  };

  const taken = (n: string) => [...st.settings.parents, ...(st.settings.carers ?? []), ...(rows ?? []).map((p) => p.name), ...Object.keys(st.settings.renamed ?? {})].includes(n);
  const openAdd = () => setWin({ kind: 'add', name: carerDefaultName(taken) });

  const appUrl = typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}`;
  const share = async (w: Extract<Win, { kind: 'code' }>, how: 'share' | 'copy') => {
    const text = inviteMessage(baby, appUrl, w.code, w.until);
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
              בלחיצה על "שיתוף" נשלחת הודעה עם הקוד והוראות קצרות להתחברות. הקוד בתוקף עד {win.until}, ואפשר להתחבר איתו בכל המכשירים של <bdi>{win.name}</bdi>.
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
    const submit = async () => {
      const name = win.name.trim();
      if (!name) return setMsg('צריך שם.');
      if (adding) showCode(await change({ action: 'peopleInvite', name }), name);
      else {
        const r = await change({ action: 'peopleRename', id: win.row.id, name });
        if (r?.ok) setWin(null);
      }
    };
    return (
      <div class="sheet-backdrop" data-testid={adding ? 'people-add' : 'people-rename'} onClick={(e) => e.target === e.currentTarget && setWin(null)}>
        <div class="sheet" role="dialog" aria-modal="true" aria-label={adding ? 'הוספת מטפל קבוע' : 'שינוי שם'}>
          <h2>{adding ? 'הוספת מטפל קבוע' : 'שינוי שם'}</h2>
          <label class="fl" for="people-name">
            השם (יופיע ליד כל רישום)
          </label>
          <input id="people-name" class="pname" data-testid="people-name" value={win.name} maxLength={NAME_MAX} onInput={(e) => setWin({ ...win, name: (e.target as HTMLInputElement).value })} />
          {adding && (
            <p class="muted">
              בלחיצה על "יצירת קוד" יופיע קוד אישי ל<bdi>{win.name.trim() || 'מטפל'}</bdi>. הקוד בתוקף ל-24 שעות, ואפשר להשתמש בו בכל המכשירים של <bdi>{win.name.trim() || 'המטפל'}</bdi>.
            </p>
          )}
          {msg && (
            <p class="err" role="alert" data-testid="people-msg">
              {msg}
            </p>
          )}
          <div class="actions">
            <button type="button" class="primary" data-testid="people-submit" disabled={busy} onClick={() => void submit()}>
              {adding ? 'יצירת קוד' : 'שמירה'}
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
          <Emo s="👥" />
        </span>
        <span>בני המשפחה</span>
      </div>
      <ul class="muted pnote plist">
        <li>הורים מתחברים עם קוד המשפחה שקיבלו בהתקנה הראשונה.</li>
        <li>אפשר להוסיף מטפלים קבועים: לכל מטפל יוצרים קוד אישי, שבתוקף ל-24 שעות.</li>
      </ul>
      <h3>מטפלים קבועים (עד שניים)</h3>
      {rows === null && !msg && <p class="muted">טוען…</p>}
      {rows !== null && rows.length === 0 && <p class="muted pnote">עדיין אין מטפלים קבועים.</p>}
      <ul class="medlist">
        {(rows ?? []).map((p) => {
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
      {parent && rows !== null && rows.length < CARERS_MAX && (
        <div class="actions">
          <button type="button" class="primary" data-testid="people-add-open" disabled={busy} onClick={() => (setMsg(''), openAdd())}>
            הוספת מטפל קבוע
          </button>
        </div>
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
