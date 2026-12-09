import { useState } from 'preact/hooks';
import { BOTTLE_MAX_ML, BOTTLE_STEP_ML, type BottleKind, bottleKindsOn, defaultMl, feedingOf, measures } from '../../shared/bottle';
import { logBottle } from '../actions';
import { setBottleKind, useEngine, usePrefs } from '../state';
import { amountStepper, measureChoice } from './Amount';
import { Emo } from '../Emo';

const NAMES: Record<BottleKind, string> = { formula: 'תמ״ל', expressed: 'חלב שאוב' };

/**
 * (owner, F18) The bottle window: the Home button "בקבוק" when the family breastfeeds and uses both kinds of bottle. Two big
 * kind buttons (the one picked last is chosen), the amount from that kind's default with − / +, then "רישום".
 */
export function BottleWindow({ onClose }: { onClose: () => void }) {
  const { settings } = useEngine();
  const prefs = usePrefs();
  const feeding = feedingOf(settings);
  const kinds = bottleKindsOn(feeding);
  const [kind, setKind] = useState<BottleKind>(() => {
    const k = prefs.bottleKind;
    return k && kinds.includes(k) ? k : kinds[0]!;
  });
  const [ml, setMl] = useState(() => defaultMl(feeding, kind));
  // (owner, F22) "ללא מדידה" or an amount, from the kind's choice in Settings; this bottle can differ
  const [measured, setMeasured] = useState(() => measures(feeding, kind));
  const pick = (k: BottleKind) => {
    setKind(k);
    setMl(defaultMl(feeding, k)); // (owner) every bottle starts from the default of its kind
    setMeasured(measures(feeding, k));
  };
  return (
    <div class="sheet-backdrop" data-testid="bottle-window" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="בקבוק">
        <h2>בקבוק</h2>
        <div class="btype" role="radiogroup">
          {kinds.map((k) => (
            <button type="button" key={k} role="radio" aria-checked={k === kind} class={k === kind ? 'on' : ''} data-testid={`bottle-kind-${k}`} onClick={() => pick(k)}>
              <span class="emo"><Emo s="🍼" v={k === 'formula' ? 'formula' : undefined} /></span>
              {NAMES[k]}
            </button>
          ))}
        </div>
        <label class="fl">כמות</label>
        {measureChoice({ measured, testId: 'bottle-measure', onChange: setMeasured })}
        {measured && amountStepper({ value: ml, min: BOTTLE_STEP_ML, max: BOTTLE_MAX_ML, testId: 'bottle-ml', label: 'כמות', onChange: setMl })}
        <p class="muted" data-testid="bottle-default">
          ברירת המחדל ל{NAMES[kind]}: {measures(feeding, kind) ? `${defaultMl(feeding, kind)} מ״ל` : 'ללא מדידה'} · אפשר לשנות בהגדרות
        </p>
        <div class="actions">
          <button
            type="button"
            class="primary"
            data-testid="bottle-log"
            onClick={() => {
              setBottleKind(kind);
              onClose();
              logBottle(kind, measured ? ml : null);
            }}
          >
            רישום
          </button>
          <button type="button" data-testid="bottle-cancel" onClick={onClose}>
            ביטול
          </button>
        </div>
      </div>
    </div>
  );
}

