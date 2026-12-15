import { type IconVariant, iconOf, splitIcons } from './icons';

/**
 * (F25) A text with emoji, drawn with BabyLog's own icons: each emoji that has one becomes its picture, the rest of the text
 * (and any emoji not drawn yet) stays as it is. The emoji itself stays in the page as hidden text, so copying, screen readers
 * and the tests still read it. Put it inside an element with class `ico`, `hi`, `ti` or `emo` (the night's red tint), or, for
 * emoji inside a line of text, pass `alone`: each icon then carries the tint itself and the words keep their colour.
 * (F30) `v="pair"`: two of the same drawing side by side, the second mirrored (pumping from both sides).
 */
export function Emo({ s, v, alone }: { s: string; v?: IconVariant | undefined; alone?: boolean }) {
  const parts = splitIcons(s);
  if (parts.length === 1) return <>{s}</>;
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p;
        const icon = iconOf(p, v === 'pair' ? (i === 3 ? 'right' : undefined) : v);
        if (!icon) return p;
        return (
          <span key={i} class={alone ? 'icw emo' : 'icw'} data-icon={icon.id}>
            <img class={icon.mirror ? 'ic mirror' : 'ic'} src={icon.url} alt="" aria-hidden="true" draggable={false} decoding="async" />
            <span class="ic-t">{p}</span>
          </span>
        );
      })}
    </>
  );
}
