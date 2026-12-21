import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Emo } from '../Emo';
import { CARDS, CONTROLLER, DOC, DOC_DATE, DOC_VERSION, WHERE, pick } from '../privacyDoc';
import type { JSX } from 'preact';

/**
 * (consent, owner 17-20 Dec 2026) "פרטיות ותנאים": a short summary first (a card per point, icon and heading), the full text
 * behind it read as a document (part A privacy, part B terms). The words live in `src/app/privacyDoc.ts`. Shown from
 * Settings, from the consent part of onboarding and from the one-time window. Every feature checks it still holds
 * (`CLAUDE.md`, privacy page check); it changes only with the owner's explicit yes.
 */
export function PrivacySummary({ onFull }: { onFull: () => void }) {
  return (
    <div class="psum" data-testid="privacy-text">
      {CARDS.map((c) => (
        <div key={c.title} class={`pcard ${c.tone}`}>
          <span class="pic emo">
            <Emo s={c.emo} v={c.v} />
          </span>
          <span class="ptx">
            <b>{c.title}</b>
            <span>{pick(c.body, WHERE)}</span>
          </span>
        </div>
      ))}
      <button type="button" class="pfull" data-testid="privacy-full" onClick={onFull}>
        לנוסח המלא: פרטיות ותנאי שימוש
        <span class="sch" aria-hidden="true">
          ‹
        </span>
      </button>
      <p class="muted pwho" data-testid="privacy-updated">
        אחראי: {CONTROLLER}. פנייה דרך ״משוב״ בהגדרות, או אל מי ששלח לכם את הקוד.
        <br />
        גרסה {DOC_VERSION} · {DOC_DATE}
      </p>
    </div>
  );
}

/** The full text, as a document: numbered headings, paragraphs and lists ("• " starts a list item). */
export function PrivacyDoc() {
  return (
    <article class="pdoc" data-testid="privacy-doc">
      <p class="muted">
        גרסה {DOC_VERSION} · {DOC_DATE}
      </p>
      {DOC.map((s) => {
        const out: JSX.Element[] = [];
        let list: string[] = [];
        const flush = () => {
          if (list.length) out.push(<ul key={out.length}>{list.map((l) => <li key={l}>{l}</li>)}</ul>);
          list = [];
        };
        for (const p of s.paras.map((x) => pick(x, WHERE))) {
          if (p.startsWith('• ')) list.push(p.slice(2));
          else {
            flush();
            out.push(<p key={out.length}>{p}</p>);
          }
        }
        flush();
        return (
          <section key={s.title}>
            {s.part && <h2 class="ppart">{s.part}</h2>}
            <h3>{s.title}</h3>
            {out}
          </section>
        );
      })}
    </article>
  );
}

/** (consent) Settings' switch for the usage counts: off drops what was counted; each change is recorded like an agreement. */
type UsageSwitch = { on: boolean; set: (on: boolean) => void };

export function Privacy({ onBack, usage }: { onBack: () => void; usage?: UsageSwitch }) {
  const [full, setFull] = useState(false);
  const [usageOn, setUsageOn] = useState(usage?.on ?? false);
  // the full text opens at its top, and going back shows the summary from its top
  const first = useRef(true);
  useLayoutEffect(() => {
    if (!first.current) document.querySelector('.main')?.scrollTo(0, 0);
    first.current = false;
  }, [full]);
  return (
    <div data-testid="privacy">
      <button type="button" class="sback" data-testid="privacy-back" onClick={full ? () => setFull(false) : onBack}>
        <span aria-hidden="true">›</span> {full ? 'פרטיות ותנאים' : 'הגדרות'}
      </button>
      {full ? (
        <>
          <h2>פרטיות ותנאי שימוש</h2>
          <PrivacyDoc />
        </>
      ) : (
        <>
          <h2>פרטיות ותנאים</h2>
          {usage && (
            <button type="button" class="prow pusage" role="switch" aria-checked={usageOn} data-testid="usage-switch" onClick={() => (usage.set(!usageOn), setUsageOn(!usageOn))}>
              <span class="t">
                <b>ספירות שימוש</b>
                <small>מספרים בלבד: כמה פעמים נפתח כל מסך ונעשתה כל פעולה. הם נשלחים ל{CONTROLLER} כדי לשפר את האפליקציה.</small>
              </span>
              <span class={`sw ${usageOn ? 'on' : ''}`} />
            </button>
          )}
          <p class="plead">בקצרה, מה קורה עם מה שנרשם ביומן:</p>
          <PrivacySummary onFull={() => setFull(true)} />
        </>
      )}
    </div>
  );
}
