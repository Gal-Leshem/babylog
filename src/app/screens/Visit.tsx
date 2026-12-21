import { useEffect, useRef, useState } from 'preact/hooks';
import { VISIT_TEXT_MAX, type VisitQuestion } from '../../shared/protocol';
import { useMemo } from 'preact/hooks';
import { feedingOf } from '../../shared/bottle';
import { tummyOf } from '../../shared/activity';
import { addDays, localDate } from '../../shared/tz';
import { visitRange, visitReport } from '../../shared/visit-report';
import { NetworkError } from '../api';
import { ageText, errorText, lifeDay } from '../labels';
import { count, engine, useEngine, useNow } from '../state';
import { currentName } from '../../shared/people';
import { rangeText, visitCopyText, visitSections } from '../visitRows';
import { babyCalled, babyWords } from '../words';
import { DateField } from './DateField';
import { Emo } from '../Emo';

const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
/** The last list this phone saw: shown at once when the screen opens, then replaced by the server's. */
const CACHE = 'bl.visit.v1';

// the copy belongs to the server it came from: a phone set up again for another server never shows the first one's questions
const server = (): string => engine.getConfig()?.url ?? '';
function cached(): VisitQuestion[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as { url?: unknown; list?: unknown } | null;
    return v && v.url === server() && Array.isArray(v.list) ? (v.list as VisitQuestion[]) : null;
  } catch {
    return null;
  }
}
function keep(list: VisitQuestion[]): void {
  try {
    localStorage.setItem(CACHE, JSON.stringify({ url: server(), list }));
  } catch {
    /* a full storage only loses the quick first look */
  }
}

/** (owner, F17) When a question was added, in words: "היום", "אתמול", "לפני 3 ימים". */
export function askedWhen(created: string, today: string): string {
  const d = created.slice(0, 10);
  if (d >= today) return 'היום';
  if (d === addDays(today, -1)) return 'אתמול';
  let n = 2;
  while (addDays(today, -n) > d && n < 400) n++;
  return `לפני ${n} ימים`;
}

/**
 * (owner, F17, 7 Dec 2026) "לביקור", the third part of Summary. Step 1: the parents' questions for the next visit, kept on the
 * server in their own tab and read when this part opens (not part of the sync: adding and deleting need a connection, and the
 * other parent's new question shows the next time the part opens). One question is deleted at once; "all" asks first and
 * deletes only the questions shown here (one the other parent added meanwhile stays).
 */
export function Visit() {
  const now = useNow(60_000);
  const renamed = useEngine().settings.renamed; // (F29) a question shows who asked it by that person's current name
  // (owner, step 2) the report runs from this date to yesterday; undefined = the last 7 days (not kept: each opening starts there)
  const [from, setFrom] = useState<string | undefined>(undefined);
  const today = localDate(now);
  const [list, setList] = useState<VisitQuestion[] | null>(cached);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState('');
  // a send whose answer was lost may still have been stored: the same text goes again with the same id (stored once), an
  // edited text with a new one (the server would take the old id as the stored question and drop the edit)
  const pending = useRef({ id: uid(), text: '' });
  // every change this screen made: an answer to the opening read that started before one is older than the screen
  const changes = useRef(0);
  // questions whose delete is on its way: an answer that still lists them does not bring them back
  const deleting = useRef(new Set<string>());
  // (owner, 7 Dec) the question open for editing (the ✎ beside ✕), with the text as typed so far
  const [edit, setEditState] = useState<{ id: string; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  // the same, readable at once by an answer that arrives (state is read only at the next render); `savingNow` stops a double tap
  const editing = useRef<{ id: string; text: string } | null>(null);
  const savingNow = useRef(false);
  const setEdit = (v: { id: string; text: string } | null) => {
    editing.current = v;
    setEditState(v);
  };
  // (review) a question open for editing that is gone (the other parent deleted it): what was typed waits in the new-question
  // field, after anything already there, and the message says so
  const editGone = (typed: string) => {
    setEdit(null);
    setText((t) => (t.trim() ? `${t.trim()} ${typed}` : typed));
    setMsg('השאלה נמחקה בינתיים. הטקסט שלה נמצא עכשיו בשדה למטה, ואפשר להוסיף אותה מחדש.');
  };

  const take = (l: VisitQuestion[]) => {
    setList(l);
    keep(l);
    const e = editing.current;
    if (e && !l.some((q) => q.id === e.id)) editGone(e.text.trim().replace(/\s+/g, ' '));
  };
  const problem = (e: unknown, what: string): string => (e instanceof NetworkError ? `${what}: אין חיבור לשרת. אפשר לנסות שוב.` : what);
  const refused = (error: string, detail: string | undefined, what: string): string =>
    error === 'unknown_action' ? 'השרת עוד מתעדכן. אפשר לנסות שוב בעוד כמה דקות.' : error === 'too_many' ? `${what}: הרשימה מלאה. אפשר למחוק שאלות שכבר נשאלו.` : `${what}: ${errorText(error, detail)}`;

  useEffect(() => {
    let live = true;
    const at = changes.current;
    engine.ask({ action: 'visitList' }).then(
      (r) => {
        if (!live || changes.current !== at) return;
        if (r.ok) take(r.visit ?? []);
        else setMsg(refused(r.error, r.detail, 'הרשימה לא נטענה'));
      },
      (e: unknown) => live && setMsg(problem(e, list ? 'מוצגת הרשימה האחרונה' : 'הרשימה לא נטענה')),
    );
    return () => {
      live = false;
    };
  }, []);

  const add = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setMsg('');
    setSure(false);
    try {
      if (pending.current.text !== body) pending.current = { id: uid(), text: body };
      const r = await engine.ask({ action: 'visitAdd', id: pending.current.id, user: engine.getConfig()?.me ?? '?', text: body });
      if (r.ok) {
        changes.current++;
        take((r.visit ?? []).filter((q) => !deleting.current.has(q.id)));
        // only what was sent goes: something typed while it was on its way stays
        setText((t) => (t.trim() === body ? '' : t));
        pending.current = { id: uid(), text: '' };
        if (!r.duplicate) count('visit.add');
      } else setMsg(refused(r.error, r.detail, 'השאלה לא נשמרה'));
    } catch (e) {
      setMsg(problem(e, 'השאלה לא נשמרה, הטקסט נשאר כאן'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!edit || savingNow.current) return;
    const { id } = edit;
    const body = edit.text.trim().replace(/\s+/g, ' ');
    if (!body) return;
    if ((list ?? []).find((q) => q.id === id)?.text === body) return setEdit(null); // nothing changed
    savingNow.current = true;
    setSaving(true);
    setMsg('');
    try {
      const r = await engine.ask({ action: 'visitEdit', id, text: body });
      if (r.ok) {
        changes.current++;
        if (editing.current?.id === id) setEdit(null);
        take((r.visit ?? []).filter((q) => !deleting.current.has(q.id)));
        count('visit.edit');
      } else if (r.error === 'not_found') {
        // the other parent deleted it meanwhile: it goes, and what was typed is not lost (it waits in the field, to add again);
        // a question this phone deleted itself while the save was on its way just goes
        changes.current++;
        setList((l) => {
          const left = (l ?? []).filter((q) => q.id !== id);
          keep(left);
          return left;
        });
        if (editing.current?.id === id) editGone(body);
      } else setMsg(refused(r.error, r.detail, 'השינוי לא נשמר'));
    } catch (e) {
      setMsg(problem(e, 'השינוי לא נשמר, הטקסט נשאר פתוח'));
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  };

  const remove = async (ids: string[], what: 'one' | 'all') => {
    const order = (list ?? []).map((q) => q.id);
    const gone = (list ?? []).filter((q) => ids.includes(q.id));
    changes.current++;
    for (const id of ids) deleting.current.add(id);
    if (editing.current && ids.includes(editing.current.id)) setEdit(null);
    setSure(false);
    setMsg('');
    setList((l) => (l ?? []).filter((q) => !ids.includes(q.id))); // at once
    const done = () => ids.forEach((id) => deleting.current.delete(id));
    try {
      const r = await engine.ask({ action: 'visitDelete', ids });
      done();
      if (r.ok) {
        // the server's list, less the questions another delete on its way has already taken off the screen
        take((r.visit ?? []).filter((q) => !deleting.current.has(q.id)));
        count(what === 'all' ? 'visit.clear' : 'visit.delete');
        return;
      }
      setMsg(refused(r.error, r.detail, 'לא נמחק'));
    } catch (e) {
      done();
      setMsg(problem(e, 'לא נמחק'));
    }
    // not deleted: put back only these questions, in their order (another delete made meanwhile stays done)
    const at = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length); // a newer one stays after
    setList((l) => {
      const now = l ?? [];
      return [...now, ...gone.filter((g) => !now.some((q) => q.id === g.id))].sort((a, b) => at(a.id) - at(b.id));
    });
  };

  const qs = list ?? [];
  return (
    <div data-testid="visit">
      <VisitRange from={from} onChange={setFrom} />
      <div class="qsec">
        <span class="ico">
            <Emo s="❓" />
          </span> שאלות לביקור
      </div>
      <div class="q vq" data-testid="visit-questions">
        {list === null ? (
          <p class="muted">טוען…</p>
        ) : qs.length === 0 ? (
          <p class="muted" data-testid="visit-empty">
            עוד אין שאלות. מה שעולה לכם בין הביקורים, כתבו כאן, ושניכם תראו את זה.
          </p>
        ) : (
          <ul>
            {qs.map((q) =>
              edit?.id === q.id ? (
                <li key={q.id} data-testid="visit-q" class="vediting">
                  <form
                    class="vedit"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save();
                    }}
                  >
                    <textarea
                      data-testid="visit-edit-text"
                      dir="auto"
                      rows={2}
                      maxLength={VISIT_TEXT_MAX}
                      value={edit.text}
                      autoFocus
                      onInput={(e) => setEdit({ id: q.id, text: (e.target as HTMLTextAreaElement).value })}
                    />
                    <div class="vbtns">
                      <button type="button" class="no" data-testid="visit-edit-cancel" onClick={() => setEdit(null)}>
                        ביטול
                      </button>
                      <button type="submit" class="yes" data-testid="visit-edit-save" disabled={saving || !edit.text.trim()}>
                        שמירה
                      </button>
                    </div>
                  </form>
                </li>
              ) : (
                <li key={q.id} data-testid="visit-q">
                  <div class="vt">
                    <span dir="auto">{q.text}</span>
                    <small>
                      <bdi>{currentName(q.user, renamed)}</bdi> · {askedWhen(q.created, today)}
                      {q.edited && <span data-testid="visit-edited"> · נערכה</span>}
                    </small>
                  </div>
                  <button
                    type="button"
                    class="vx ve"
                    aria-label="עריכת השאלה"
                    data-testid="visit-edit"
                    onClick={() => {
                      setEdit({ id: q.id, text: q.text });
                      setSure(false);
                      setMsg('');
                    }}
                  >
                    ✎
                  </button>
                  <button type="button" class="vx" aria-label="מחיקת השאלה" data-testid="visit-del" onClick={() => void remove([q.id], 'one')}>
                    ✕
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
        <form
          class="vadd"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input
            type="text"
            data-testid="visit-text"
            placeholder="שאלה חדשה…"
            maxLength={VISIT_TEXT_MAX}
            enterKeyHint="done"
            value={text}
            onInput={(e) => setText((e.target as HTMLInputElement).value)}
          />
          <button type="submit" data-testid="visit-add" disabled={busy || !text.trim()}>
            הוספה
          </button>
        </form>
        {msg && (
          <p class="err" data-testid="visit-msg">
            {msg}
          </p>
        )}
        {qs.length > 1 &&
          (sure ? (
            <div class="vsure" data-testid="visit-sure">
              <p>{qs.length === 2 ? 'למחוק את שתי השאלות?' : `למחוק את כל ${qs.length} השאלות?`}</p>
              <div>
                <button type="button" class="no" data-testid="visit-clear-no" onClick={() => setSure(false)}>
                  ביטול
                </button>
                <button type="button" class="yes" data-testid="visit-clear-yes" onClick={() => void remove(qs.map((q) => q.id), 'all')}>
                  מחיקה
                </button>
              </div>
            </div>
          ) : (
            <button type="button" class="vclear" data-testid="visit-clear" onClick={() => setSure(true)}>
              <span class="ico"><Emo s="🗑️" /></span> מחיקת כל השאלות
            </button>
          ))}
      </div>
      <VisitNumbers from={from} questions={list && list.map((q) => q.text)} />
    </div>
  );
}

/** (owner, step 2) "הדו״ח מתאריך": a date (the phone's own picker) and "7 ימים אחרונים"; the days the numbers rest on. */
function VisitRange({ from, onChange }: { from: string | undefined; onChange: (d: string | undefined) => void }) {
  const { events, settings } = useEngine();
  const now = useNow(60_000);
  const r = visitRange(now, from, settings.babyBirth);
  const logged = useMemo(() => new Set(events.filter((e) => e.start >= r.from && e.start.slice(0, 10) <= r.to).map((e) => e.start.slice(0, 10))).size, [events, r.from, r.to]);
  // (review, 7 Dec) only the days the phone does not hold yet are fetched (down to the earliest fetched so far); while they come
  // the line says so, and when they could not come it says that, never fewer days shown as days with nothing logged
  const held = useRef(engine.defaultRange().from);
  const [load, setLoad] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [again, setAgain] = useState(0);
  useEffect(() => {
    const want = r.from;
    if (want >= held.current) return void setLoad('idle');
    let live = true;
    setLoad('busy');
    void engine.ensureRange(want, addDays(held.current, -1)).then(
      (ok) => {
        if (ok && want < held.current) held.current = want;
        if (live) setLoad(ok ? 'idle' : 'failed');
      },
      () => live && setLoad('failed'),
    );
    return () => {
      live = false;
    };
  }, [r.from, again]);
  const days = Math.round((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000) + 1;
  return (
    <div class="q vr" data-testid="visit-range">
      <div class="qq">הדו״ח מתאריך</div>
      <div class="vfrom">
        <DateField value={r.from} min={r.min} max={r.to} onChange={(d) => onChange(d)} testId="visit-from" />
        <button type="button" class={`chip${from === undefined ? ' on' : ''}`} data-testid="visit-7" onClick={() => onChange(undefined)}>
          7 ימים אחרונים
        </button>
      </div>
      <div class="qbasis" data-testid="visit-basis">
        {rangeText(r.from, r.to)} · {load === 'busy' ? 'טוען את הימים…' : `יש רישום ב-${logged} מתוך ${days} ימים`}
        {load === 'failed' && (
          <span class="vfail" data-testid="visit-load-failed">
            {' '}
            · חלק מהימים לא נטענו.{' '}
            <button type="button" class="link" data-testid="visit-load-again" onClick={() => setAgain((n) => n + 1)}>
              לנסות שוב
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

/** (owner, step 2) "במספרים": a card per subject in its tone; counts and the family's own medians, never a norm. */
function VisitNumbers({ from, questions }: { from: string | undefined; questions: readonly string[] | null }) {
  const { events, settings } = useEngine();
  const now = useNow(60_000);
  const today = localDate(now);
  const { report, sections } = useMemo(() => {
    const r = visitReport(events, now, { from, birth: settings.babyBirth, mergeWindowMin: settings.mergeWindowMin, medicines: settings.medicines, tummyOn: tummyOf(settings).on });
    return { report: r, sections: visitSections(r, today, { nursing: feedingOf(settings).breast }) };
  }, [events, settings, from, today, Math.floor(now / 3_600_000)]);
  // (owner, F17 step 3) one button copies the report and the questions as text, for a note or a message before the visit
  const [copied, setCopied] = useState('');
  const shown = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(shown.current), []);
  const say = (m: string) => {
    setCopied(m);
    clearTimeout(shown.current);
    shown.current = setTimeout(() => setCopied(''), 5000);
  };
  const copy = () => {
    const age = ageText(settings.babyBirth, today);
    const title =
      age && lifeDay(settings.babyBirth, today) !== 1
        ? `לקראת הביקור · ${babyCalled(settings.babyName, settings.babySex)} ${babyWords(settings.babySex).aged} ${age}`
        : 'לקראת הביקור';
    // (review) the list not loaded yet (no copy on this phone, no answer yet): the report goes, and the message says so
    const text = visitCopyText({ title, report, sections, questions: questions ?? [] });
    if (!navigator.clipboard) return say('לא ניתן להעתיק במכשיר הזה');
    navigator.clipboard.writeText(text).then(
      () => {
        say(questions ? 'הועתק. אפשר להדביק בפתק או בהודעה.' : 'הועתק בלי השאלות: הרשימה עוד לא נטענה.');
        count('visit.copy');
      },
      () => say('לא ניתן להעתיק'),
    );
  };
  return (
    <div data-testid="visit-numbers">
      <div class="qsec">
        {/* (owner, 7 Dec) one title for any range: the period itself is in the line above */}
        <span class="ico"><Emo s="📋" /></span> הדו״ח במספרים
      </div>
      {sections.map((s) => (
        <div class={`vs t-${s.tone}`} key={s.tone} data-testid={`visit-sec-${s.tone}`}>
          <h3>
            <span class="sc ico"><Emo s={s.icon} v={s.tone === 'meds' ? 'supplements' : undefined} /></span>
            {s.title}
          </h3>
          {s.rows.map((row) => (
            <div class={`vrow${row.waiting ? ' wait' : ''}`} key={row.id} data-testid={`visit-row-${row.id}`}>
              <span>
                {/* (feedback #17) the medicine's icon after its name: before it, it broke the order of the words */}
                <bdi>{row.label}</bdi>
                {row.icon && <> <span class="emo"><Emo s={row.icon} /></span></>}
              </span>
              <b>
                {row.value}
                {row.sub && <small>{row.sub}</small>}
              </b>
            </div>
          ))}
        </div>
      ))}
      <p class="vnote">״בדרך כלל״ הוא האמצע של הימים, ״בין״ הוא חצי הימים האמצעיים. נרשם ע״י ההורים; לא ייעוץ רפואי.</p>
      <button type="button" class="vcopy" data-testid="visit-copy" onClick={copy}>
        <span class="ico"><Emo s="📋" /></span> {questions?.length ? 'העתקת הדו״ח והשאלות' : 'העתקת הדו״ח'}
      </button>
      {copied && (
        <p class="vcopied" data-testid="visit-copied" role="status">
          {copied}
        </p>
      )}
    </div>
  );
}
