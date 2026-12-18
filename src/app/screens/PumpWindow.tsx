import { useState } from 'preact/hooks';
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML } from '../../shared/bottle';
import { nextSide } from '../../shared/domain';
import { PUMP_MAX_MINUTES, PUMP_MIN_MINUTES, type PumpSide, parsePump } from '../../shared/pump';
import type { BabyEvent } from '../../shared/types';
import { logPump, setPumpMl } from '../actions';
import { KIND_ICON, KIND_LABEL, pumpKind, timeOf } from '../labels';
import { useEngine } from '../state';
import { Emo } from '../Emo';

/**
 * (owner, F30, 15 Dec 2026) The pumping window, from Home's "שאיבה": left, right, or both sides. A tap logs it at once (no
 * confirm), with the usual toast. "הבא" marks the side the next feeding would start from (the side not emptied last).
 */
export function PumpWindow({ onClose }: { onClose: () => void }) {
  const { events } = useEngine();
  const next = nextSide(events);
  const pick = (s: PumpSide) => {
    onClose();
    logPump(s);
  };
  const choice = (s: PumpSide, label: string) => (
    <button type="button" class={`${s === 'both' ? 'both' : ''} ${s === next ? 'next' : ''}`} data-testid={`pump-${s}`} data-next={s === next ? '1' : undefined} onClick={() => pick(s)}>
      {s === next && (
        <span class="tagnext" data-testid="pump-next">
          הבא
        </span>
      )}
      <span class="ico">
        <Emo s={KIND_ICON[pumpKind(s)]} v={s === 'right' ? 'right' : s === 'both' ? 'pair' : undefined} />
      </span>
      {label}
    </button>
  );
  return (
    <div class="sheet-backdrop" data-testid="pump-window" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet t-pump" role="dialog" aria-modal="true" aria-label="שאיבה">
        <h2>שאיבה</h2>
        {/* (owner) left on the left, right on the right, as on the nursing buttons; both below */}
        <div class="pumppick">
          {choice('left', 'שמאל')}
          {choice('right', 'ימין')}
          {choice('both', 'שני הצדדים')}
        </div>
        {/* (owner, 15 Dec, round 2) warm and short: what "הבא" means, and that the amount comes later;
            (owner, 15 Dec evening) the tag itself in the text, not quote marks, and each sentence its own balanced lines */}
        <div class="muted pumpnote" data-testid="pump-note">
          <p>
            <span class="tagnote">הבא</span> מסמן את הצד שהגיע תורו, כדי ששני הצדדים יתרוקנו באותה מידה.
          </p>
          <p>כמה נשאב ובכמה זמן, אפשר להוסיף אחר כך בהקשה על השאיבה ברשימה.</p>
        </div>
        <div class="actions">
          <button type="button" data-testid="pump-cancel" onClick={onClose}>
            ביטול
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * (owner, F30) "כמה נשאב?": the amount of a pump, after it. An empty field and the phone's number pad: no number is suggested
 * (owner: no amount that could read as a norm she is expected to meet). "שמירה" only with a valid amount.
 */
export function PumpMlWindow({ event, onClose }: { event: BabyEvent; onClose: () => void }) {
  const p = parsePump(event.detail);
  const [text, setText] = useState(p?.ml ? String(p.ml) : '');
  const [minText, setMinText] = useState(p?.min ? String(p.min) : '');
  if (!p) return null;
  // (F32) each field may stay empty; "שמירה" once one is filled and every filled one is in range
  const num = (t: string) => (t.trim() === '' ? null : /^\d{1,3}$/.test(t.trim()) ? Number(t.trim()) : NaN);
  const ml = num(text);
  const min = num(minText);
  const mlOk = ml === null || (ml >= BOTTLE_MIN_ML && ml <= BOTTLE_MAX_ML);
  const minOk = min === null || (min >= PUMP_MIN_MINUTES && min <= PUMP_MAX_MINUTES);
  const ok = (ml !== null || min !== null) && mlOk && minOk;
  const save = () => {
    if (!ok) return;
    onClose();
    setPumpMl(event, ml, min);
  };
  return (
    <div class="sheet-backdrop" data-testid="pump-ml-window" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet t-pump" role="dialog" aria-modal="true" aria-label="כמה נשאב, ובכמה זמן?">
        <div class="mlhead">
          <span class="ico">
            <Emo s={KIND_ICON[pumpKind(p.side)]} v={p.side === 'right' ? 'right' : p.side === 'both' ? 'pair' : undefined} />
          </span>
          <h2>כמה נשאב, ובכמה זמן?</h2>
        </div>
        <p class="muted mlwhen">
          {KIND_LABEL[pumpKind(p.side)]} · {timeOf(event.start)}
        </p>
        <form
          class="mlfield"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label class="mlpart">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoFocus
              maxLength={3}
              placeholder="כמות"
              aria-label="כמות במ״ל"
              data-testid="pump-ml-input"
              value={text}
              onInput={(e) => setText((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
            />
            <span>מ״ל</span>
          </label>
          {/* (F32) how long it lasted, typed like the amount: an empty field, no number suggested */}
          <label class="mlpart">
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={3}
              placeholder="משך"
              aria-label="משך בדקות"
              data-testid="pump-min-input"
              value={minText}
              onInput={(e) => setMinText((e.target as HTMLInputElement).value.replace(/\D/g, ''))}
            />
            <span>דק׳</span>
          </label>
          <button type="submit" hidden />
        </form>
        <p class="muted mlboth">משני הצדדים? רושמים את שניהם יחד. אפשר למלא רק אחד מהשניים.</p>
        <div class="actions">
          <button type="button" class="primary" data-testid="pump-ml-save" disabled={!ok} onClick={save}>
            שמירה
          </button>
          <button type="button" data-testid="pump-ml-cancel" onClick={onClose}>
            ביטול
          </button>
        </div>
      </div>
    </div>
  );
}
