import { useState } from 'preact/hooks';
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML } from '../../shared/bottle';
import { nextSide } from '../../shared/domain';
import { type PumpSide, parsePump } from '../../shared/pump';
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
          <p>את הכמות אפשר להוסיף אחר כך, בהקשה על השאיבה ברשימה.</p>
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
  if (!p) return null;
  const ml = /^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : NaN;
  const ok = ml >= BOTTLE_MIN_ML && ml <= BOTTLE_MAX_ML;
  const save = () => {
    if (!ok) return;
    onClose();
    setPumpMl(event, ml);
  };
  return (
    <div class="sheet-backdrop" data-testid="pump-ml-window" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet t-pump" role="dialog" aria-modal="true" aria-label="כמה נשאב?">
        <div class="mlhead">
          <span class="ico">
            <Emo s={KIND_ICON[pumpKind(p.side)]} v={p.side === 'right' ? 'right' : p.side === 'both' ? 'pair' : undefined} />
          </span>
          <h2>כמה נשאב?</h2>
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
        </form>
        <p class="muted mlboth">משני הצדדים? רושמים את שניהם יחד.</p>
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
