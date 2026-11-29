import { useMemo, useState } from 'preact/hooks';
import { useEngine } from '../state';
import { nursingCheck, nursingCheckLines } from '../../shared/nursing-check';

/**
 * (owner, F20, 29 Nov) TEMPORARY: the feasibility check for nursing length without a timer, on the owner's phone only (the
 * button shows only with the owner's server, which gives a sheet link). Numbers only, computed here from the loaded days;
 * "העתקה" copies the same lines for the owner to paste into the chat. Remove once F20 is decided.
 */
export function NursingCheck({ onBack }: { onBack: () => void }) {
  const { events, settings } = useEngine();
  const lines = useMemo(() => nursingCheckLines(nursingCheck(events, settings.mergeWindowMin)), [events, settings.mergeWindowMin]);
  const [msg, setMsg] = useState('');
  const copy = () => {
    void navigator.clipboard?.writeText(lines.join('\n')).then(
      () => setMsg('הועתק'),
      () => setMsg('לא ניתן להעתיק'),
    );
  };
  return (
    <div data-testid="nursing-check">
      <div class="actions">
        <button type="button" data-testid="nc-back" onClick={onBack}>
          חזרה להגדרות
        </button>
        <button type="button" data-testid="nc-copy" onClick={copy}>
          העתקה
        </button>
        {msg && <span class="muted">{msg}</span>}
      </div>
      <h2>בדיקת אורך הנקה</h2>
      <p class="muted">בדיקה זמנית: כמה זמן עובר מלחיצה על צד אחד ועד הלחיצה על הצד השני. מספרים בלבד, בלי תאריכים ושעות.</p>
      <ul class="loglist">
        {lines.map((l, i) => (
          <li key={i} data-testid="nc-line">
            <bdi>{l}</bdi>
          </li>
        ))}
      </ul>
    </div>
  );
}
