import { useEffect, useRef, useState } from 'preact/hooks';
import { VISIT_TEXT_MAX, type VisitQuestion } from '../../shared/protocol';
import { addDays, localDate } from '../../shared/tz';
import { NetworkError } from '../api';
import { errorText } from '../labels';
import { count, engine, useNow } from '../state';

const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
/** The last list this phone saw: shown at once when the screen opens, then replaced by the server's. */
const CACHE = 'bl.visit.v1';

function cached(): VisitQuestion[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE) ?? 'null') as unknown;
    return Array.isArray(v) ? (v as VisitQuestion[]) : null;
  } catch {
    return null;
  }
}
function keep(list: VisitQuestion[]): void {
  try {
    localStorage.setItem(CACHE, JSON.stringify(list));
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
  const today = localDate(now);
  const [list, setList] = useState<VisitQuestion[] | null>(cached);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState('');
  const addId = useRef(uid());

  const take = (l: VisitQuestion[]) => {
    setList(l);
    keep(l);
  };
  const problem = (e: unknown, what: string): string => (e instanceof NetworkError ? `${what}: אין חיבור לשרת. נסו שוב.` : what);
  const refused = (error: string, detail: string | undefined, what: string): string =>
    error === 'unknown_action' ? 'השרת עוד מתעדכן. נסו שוב בעוד כמה דקות.' : error === 'too_many' ? `${what}: הרשימה מלאה, מחקו שאלות שנשאלו.` : `${what}: ${errorText(error, detail)}`;

  useEffect(() => {
    let live = true;
    engine.ask({ action: 'visitList' }).then(
      (r) => {
        if (!live) return;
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
      const r = await engine.ask({ action: 'visitAdd', id: addId.current, user: engine.getConfig()?.me ?? '?', text: body });
      if (r.ok) {
        take(r.visit ?? []);
        // only what was sent goes: something typed while it was on its way stays
        setText((t) => (t.trim() === body ? '' : t));
        addId.current = uid();
        count('visit.add');
      } else setMsg(refused(r.error, r.detail, 'השאלה לא נשמרה'));
    } catch (e) {
      setMsg(problem(e, 'השאלה לא נשמרה, הטקסט נשאר כאן'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (ids: string[], what: 'one' | 'all') => {
    const before = list ?? [];
    setSure(false);
    setMsg('');
    setList(before.filter((q) => !ids.includes(q.id))); // at once; put back if the server did not take it
    try {
      const r = await engine.ask({ action: 'visitDelete', ids });
      if (r.ok) {
        take(r.visit ?? []);
        count(what === 'all' ? 'visit.clear' : 'visit.delete');
      } else {
        setList(before);
        setMsg(refused(r.error, r.detail, 'לא נמחק'));
      }
    } catch (e) {
      setList(before);
      setMsg(problem(e, 'לא נמחק'));
    }
  };

  const qs = list ?? [];
  return (
    <div data-testid="visit">
      <div class="qsec">
        <span class="ico">❓</span> שאלות לביקור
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
            {qs.map((q) => (
              <li key={q.id} data-testid="visit-q">
                <div class="vt">
                  <span dir="auto">{q.text}</span>
                  <small>
                    <bdi>{q.user}</bdi> · {askedWhen(q.created, today)}
                  </small>
                </div>
                <button type="button" class="vx" aria-label="מחיקת השאלה" data-testid="visit-del" onClick={() => void remove([q.id], 'one')}>
                  ✕
                </button>
              </li>
            ))}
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
            placeholder="שאלה חדשה..."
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
              <span class="ico">🗑️</span> מחיקת כל השאלות
            </button>
          ))}
      </div>
    </div>
  );
}
