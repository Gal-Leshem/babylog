/**
 * Visual QA measurements, run inside the page (`page.evaluate(measurePage)`): self-contained, no imports, no closures.
 * Measures what is on top (a window's backdrop hides the screen under it) and returns findings with the box to mark.
 * RTL: a line STARTS at its right edge. Thresholds are in CSS px: 0 is aligned, a near miss (about 1 to 6 px) is a finding,
 * more is taken as meant (an indent, another column).
 */
export type Box = [number, number, number, number];
/** `box` frames the whole finding; `marks`, when given, frame each thing in it (drawn instead of the box). */
export type Finding = { kind: string; where: string; detail: string; box: Box; marks?: Box[] };

export function measurePage(): Finding[] {
  const out: Finding[] = [];
  const vw = document.documentElement.clientWidth;
  const r2 = (n: number) => Math.round(n * 2) / 2;
  type Ink = { l: number; r: number; t: number; b: number; el: Element; kind: 'text' | 'icon' | 'box'; text?: string };

  const hidden = (e: Element) => {
    for (let x: Element | null = e; x; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return true;
    }
    return false;
  };
  /** On top: the element (or one inside it, or around it) is what a finger would hit at the point. */
  const onTop = (e: Element, x: number, y: number) => {
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) {
      const backdrop = [...document.querySelectorAll('.sheet-backdrop')].pop();
      return !backdrop || backdrop.contains(e); // below the fold: on top unless a window covers the screen
    }
    const hit = document.elementFromPoint(x, y);
    return !!hit && (hit === e || e.contains(hit) || hit.contains(e));
  };
  const name = (e: Element) => {
    const own = (x: Element) => x.tagName.toLowerCase() + (typeof x.className === 'string' && x.className.trim() ? '.' + x.className.trim().split(/\s+/)[0] : '');
    const t = e.closest('[data-testid]');
    const tid = t ? `[${t.getAttribute('data-testid')}]` : '';
    return t === e ? `${tid}${own(e)}` : `${tid} ${own(e)}`.trim();
  };
  const isCard = (e: Element) => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    const filled = s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none' || s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0;
    return parseFloat(s.borderTopRightRadius) >= 8 && filled && r.width > 60 && r.height > 24;
  };
  const ICON = 'img, svg, .sc, .ico, [role=img]';
  const LAYER = 'nav, .tabs, .sheet-backdrop, main';

  const all = [...document.querySelectorAll('body *')].filter((e) => !hidden(e));
  const cards = all.filter(isCard);
  const roots = [document.querySelector('main') ?? document.body, ...cards];
  const ownCard = (e: Element) => {
    for (let x = e.parentElement; x; x = x.parentElement) if (cards.includes(x)) return x;
    return roots[0]!;
  };

  // every ink on screen once: text runs, icons (outermost only), and the cards themselves
  const inks: Ink[] = [];
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const p = n.parentElement;
    if (!p || !n.textContent?.trim() || hidden(p) || p.closest('.ic-t, script, style, noscript')) continue;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    for (const x of rg.getClientRects()) {
      if (x.width < 0.5 || !onTop(p, x.left + x.width / 2, x.top + x.height / 2)) continue;
      inks.push({ l: x.left, r: x.right, t: x.top, b: x.bottom, el: p, kind: 'text', text: n.textContent.trim().slice(0, 24) });
    }
  }
  for (const e of all.filter((e) => e.matches(ICON) && !e.parentElement?.closest(ICON))) {
    const x = e.getBoundingClientRect();
    if (x.width > 3 && onTop(e, x.left + x.width / 2, x.top + x.height / 2)) inks.push({ l: x.left, r: x.right, t: x.top, b: x.bottom, el: e, kind: 'icon' });
  }
  for (const c of cards) {
    const x = c.getBoundingClientRect();
    if (onTop(c, x.left + Math.min(12, x.width / 2), x.top + Math.min(12, x.height / 2)) || onTop(c, x.left + x.width / 2, x.top + x.height / 2))
      inks.push({ l: x.left, r: x.right, t: x.top, b: x.bottom, el: c, kind: 'box' });
  }
  const sameLine = (a: Ink, b: Ink) => Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.4 * Math.min(a.b - a.t, b.b - b.t);
  const box = (...xs: Ink[]): Box => {
    const l = Math.min(...xs.map((x) => x.l)), t = Math.min(...xs.map((x) => x.t));
    return [r2(l), r2(t), r2(Math.max(...xs.map((x) => x.r)) - l), r2(Math.max(...xs.map((x) => x.b)) - t)];
  };
  /** Centred on purpose: the ink sits in the middle of the box it is laid out in. */
  const centred = (i: Ink) => {
    for (let x: Element | null = i.kind === 'text' ? i.el : i.el.parentElement; x; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (s.textAlign === 'center' || (s.display.includes('flex') && (s.justifyContent === 'center' || (s.flexDirection.startsWith('column') && s.alignItems === 'center')))) return true;
      if (s.display !== 'inline' && s.display !== 'contents') {
        const r = x.getBoundingClientRect();
        if (r.width - (i.r - i.l) > 6) return Math.abs((r.left + r.right) / 2 - (i.l + i.r) / 2) < 1.5 && Math.abs(r.right - i.r) > 6;
      }
    }
    return false;
  };

  // 1. start lines inside one card (and on the screen itself): text with text, icon with icon, icon with text, box with box.
  // Lines that start at the same place form one start line; two start lines a near miss apart are ONE finding, every line marked.
  for (const root of roots) {
    const rr = root.getBoundingClientRect();
    const mine = inks.filter((i) => i.el !== root && ownCard(i.el) === root);
    const starts = mine.filter((a) => !centred(a) && !mine.some((b) => b !== a && b.r > a.r + 0.5 && sameLine(a, b)));
    // a label over a field sits a little in (a rule, not a miss); (owner, 13 Dec) outside the cards only like with like
    const families = root === roots[0] ? ['text', 'icon', 'box'] : ['text icon', 'box'];
    for (const fam of families) {
      const group = starts.filter((i) => fam.split(' ').includes(i.kind)).sort((a, b) => b.r - a.r);
      const lines: Ink[][] = [];
      for (const i of group) {
        const l = lines.find((l) => Math.abs(l[0]!.r - i.r) < 0.75);
        if (l) l.push(i);
        else lines.push([i]);
      }
      lines.sort((a, b) => b[0]!.r - a[0]!.r);
      for (let k = 1; k < lines.length; k++) {
        const a = lines[k - 1]!, b = lines[k]!;
        const d = a[0]!.r - b[0]!.r;
        if (d < 0.75 || d > 6) continue;
        // near each other on the screen: the eye compares lines that are close, not the top with the bottom
        const near = (x: Ink) => (a.includes(x) ? b : a).some((y) => Math.abs(x.t - y.t) < 260);
        const shown = [...a, ...b].filter(near);
        if (!shown.length) continue;
        const say = (l: Ink[]) => [...new Set(l.filter(near).map((i) => (i.text ? `«${i.text}»` : i.kind)))].slice(0, 3).join(', ');
        out.push({
          kind: 'start line',
          where: `${name(root)} :: ${[...new Set(a.filter(near).map((i) => name(i.el)))].slice(0, 2).join(', ')} | ${[...new Set(b.filter(near).map((i) => name(i.el)))].slice(0, 2).join(', ')}`,
          detail: `two start lines ${r2(d)} px apart (${r2(rr.right - a[0]!.r)} and ${r2(rr.right - b[0]!.r)} px from the edge): ${say(a)} | ${say(b)}`,
          box: box(...shown),
          marks: shown.map((i) => box(i)),
        });
      }
    }
  }

  // 1b. (standards.md, alignment 2 and 3) text outside the cards, beside a card: on the cards' edge (page level: a title, a
  // back link) or on the text line inside the card (section level: a heading or note of that card), nothing in between
  const main = roots[0]!;
  const topCards = cards.filter((c) => ownCard(c) === main && main.contains(c));
  const mw = main.getBoundingClientRect().width;
  const innerLine = (c: Element) => {
    const mineIn = inks.filter((i) => i.kind !== 'box' && i.el !== c && c.contains(i.el) && !centred(i));
    return mineIn.length ? Math.max(...mineIn.map((i) => i.r)) : null;
  };
  const doneOut = new Set<Element>();
  for (const i of inks) {
    if (i.kind === 'box' || doneOut.has(i.el) || ownCard(i.el) !== main || !main.contains(i.el) || centred(i)) continue;
    if (inks.some((o) => o !== i && o.el !== i.el && ownCard(o.el) === main && o.r > i.r + 0.5 && sameLine(o, i))) continue; // not the line's start
    // the card it belongs to: the one below it (a heading and its subtitle come before their card), else the one above (a note)
    let best: Element | null = null;
    for (const below of [true, false]) {
      let bestGap = 61;
      for (const c of topCards) {
        const r = c.getBoundingClientRect();
        if (r.width < 0.3 * mw || i.r < r.left || i.r > r.right + 8) continue; // the card under the text's start (cards side by side count)
        const gap = below ? r.top - i.b : i.t - r.bottom;
        if (gap >= 0 && gap < bestGap) { best = c; bestGap = gap; }
      }
      if (best) break;
    }
    if (!best) continue;
    const E = best.getBoundingClientRect().right, I = innerLine(best);
    if (I === null) continue;
    const dE = Math.abs(i.r - E), dI = Math.abs(i.r - I);
    if (dE < 0.75 || dI < 0.75 || i.r < I - 6 || i.r > E + 0.75) continue; // on a line, or deeper in on purpose
    doneOut.add(i.el);
    out.push({
      kind: 'outside line',
      where: `${name(i.el)} | ${name(best)}`,
      detail: `«${i.text ?? 'icon'}» starts ${r2(vw - i.r)} px from the screen's edge; the card beside it: edge at ${r2(vw - E)}, its text at ${r2(vw - I)} (a title goes on the edge, a heading or note of the card on its text)`,
      box: box(i),
    });
  }

  // 2. icons in a column (one under another) or a row: same centre and same size
  const icons = inks.filter((i) => i.kind === 'icon');
  for (let i = 0; i < icons.length; i++)
    for (let j = i + 1; j < icons.length; j++) {
      const a = icons[i]!, b = icons[j]!;
      const ka = ownCard(a.el), kb = ownCard(b.el);
      if (a.el.closest(LAYER) !== b.el.closest(LAYER)) continue; // the tab bar, a window and the screen are apart
      const siblings = ka !== kb && ka.parentElement === kb.parentElement && String(ka.className).split(' ')[0] === String(kb.className).split(' ')[0];
      const ca = (a.l + a.r) / 2, cb = (b.l + b.r) / 2, ma = (a.t + a.b) / 2, mb = (b.t + b.b) / 2;
      const wa = a.r - a.l, wb = b.r - b.l;
      const column = ka === kb && Math.abs(ca - cb) < 8 && Math.abs(ma - mb) < 160 && !sameLine(a, b); // a list: one card
      // a row: one card, or cards side by side; tiles of one height side by side (Home's buttons) up to 24 px apart, as their
      // contents are centred each on its own (a tag or dots in one tile moved its icon 8 to 10 px, past the 8 px window)
      const kr = ka.getBoundingClientRect(), kq = kb.getBoundingClientRect();
      const level = siblings && Math.abs(kr.top - kq.top) < 1 && Math.abs(kr.bottom - kq.bottom) < 1;
      const row = level ? Math.abs(ma - mb) < 24 : (ka === kb || siblings) && sameLine(a, b) && Math.abs(ma - mb) < 8;
      if (column && Math.abs(ca - cb) >= 0.75)
        out.push({ kind: 'icon column', where: `${name(a.el)} | ${name(b.el)}`, detail: `centres ${r2(Math.abs(ca - cb))} px apart across`, box: box(a, b) });
      if (row && Math.abs(ma - mb) >= 0.75)
        out.push({ kind: 'icon row', where: `${name(a.el)} | ${name(b.el)}`, detail: `centres ${r2(Math.abs(ma - mb))} px apart up and down`, box: box(a, b) });
      if ((column || row) && Math.abs(wa - wb) >= 1 && Math.abs(wa - wb) <= 6 && a.el.tagName === b.el.tagName)
        out.push({ kind: 'icon size', where: `${name(a.el)} | ${name(b.el)}`, detail: `${r2(wa)} vs ${r2(wb)} px wide`, box: box(a, b) });
    }

  // 3. an icon and the words beside it: middle on middle, and the same gap as its siblings
  const gaps = new Map<string, { gap: number; ink: Ink }[]>();
  for (const ic of icons) {
    const words = inks.filter((t) => t.kind === 'text' && sameLine(ic, t) && t.r <= ic.l + 1 && ic.l - t.r < 24);
    if (!words.length) continue;
    const w = words.reduce((a, b) => (b.r > a.r ? b : a));
    // the words beside the icon: every line of them that the icon's height reaches (a title and its subtitle together)
    const block = inks.filter((t) => t.kind === 'text' && t.r <= ic.l + 1 && ic.l - t.r < 24 && t.b > ic.t - 2 && t.t < ic.b + 2);
    const bt = Math.min(...block.map((t) => t.t)), bb = Math.max(...block.map((t) => t.b));
    const dy = (ic.t + ic.b) / 2 - (bt + bb) / 2;
    if (Math.abs(dy) > 2.5 && Math.abs(dy) < 12)
      out.push({ kind: 'icon middle', where: `${name(ic.el)} | ${name(w.el)}`, detail: `icon ${r2(Math.abs(dy))} px ${dy < 0 ? 'above' : 'below'} the middle of «${w.text}»${block.length > 1 ? ' and the lines with it' : ''}`, box: box(ic, ...block) });
    const key = `${name(ownCard(ic.el))} ${name(ic.el.parentElement!)}`;
    gaps.set(key, [...(gaps.get(key) ?? []), { gap: ic.l - w.r, ink: w }]);
  }
  for (const [key, gs] of gaps) {
    if (gs.length < 2) continue;
    const lo = Math.min(...gs.map((g) => g.gap)), hi = Math.max(...gs.map((g) => g.gap));
    if (hi - lo >= 1 && hi - lo <= 8) out.push({ kind: 'icon gap', where: key, detail: `gap between icon and words ${r2(lo)} to ${r2(hi)} px in the same kind of row`, box: box(...gs.map((g) => g.ink)) });
  }

  // 4. words cut off, out of the screen, or on top of other words
  for (const e of all) {
    if (!(e instanceof HTMLElement) || !e.textContent?.trim() || e.children.length > 3) continue;
    const s = getComputedStyle(e);
    if (e.scrollWidth > e.clientWidth + 1 && s.overflowX !== 'visible' && s.overflowX !== 'auto' && s.overflowX !== 'scroll' && !(e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement)) {
      const x = e.getBoundingClientRect();
      if (onTop(e, x.left + x.width / 2, x.top + x.height / 2))
        out.push({ kind: 'cut off', where: name(e), detail: `«${e.textContent.trim().slice(0, 30)}» needs ${e.scrollWidth} px, has ${e.clientWidth}${s.textOverflow === 'ellipsis' ? ' (…)' : ''}`, box: box({ l: x.left, r: x.right, t: x.top, b: x.bottom, el: e, kind: 'box' }) });
    }
  }
  for (const i of inks)
    if (i.kind !== 'box' && (i.r > vw + 0.5 || i.l < -0.5)) out.push({ kind: 'off screen', where: name(i.el), detail: `«${i.text ?? 'icon'}» reaches ${r2(i.l)}..${r2(i.r)} of ${vw}`, box: box(i) });
  const texts = inks.filter((i) => i.kind === 'text');
  for (let i = 0; i < texts.length; i++)
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i]!, b = texts[j]!;
      if (a.el === b.el) continue;
      const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (w > 2 && h > 3) out.push({ kind: 'overlap', where: `${name(a.el)} | ${name(b.el)}`, detail: `«${a.text}» and «${b.text}» cover each other (${r2(w)}x${r2(h)} px)`, box: box(a, b) });
    }

  // 5. hard to read or to hit: tiny text, low contrast, small tap targets
  const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
  const lum = ([r, g, b]: number[]) => {
    const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
  };
  const seenEl = new Set<Element>();
  for (const t of texts) {
    if (seenEl.has(t.el)) continue;
    seenEl.add(t.el);
    const s = getComputedStyle(t.el);
    const size = parseFloat(s.fontSize);
    if (/^[●•·‹›✓✔︎\s]+$/.test(t.text ?? '')) continue; // decorative glyphs (the tummy dots, a chevron) are not text
    if (size < 11) out.push({ kind: 'tiny text', where: name(t.el), detail: `«${t.text}» at ${size} px`, box: box(t) });
    if (t.el.closest(':disabled, [aria-disabled=true]')) continue;
    let bg: number[] | null = null;
    for (let x: Element | null = t.el; x; x = x.parentElement) {
      const xs = getComputedStyle(x);
      if (xs.backgroundImage !== 'none') break;
      const c = rgb(xs.backgroundColor);
      if (c.length >= 3 && (c[3] ?? 1) > 0.9) { bg = c; break; }
    }
    if (!bg) continue;
    const fg = rgb(s.color);
    const a = (fg[3] ?? 1) * Number(s.opacity);
    const mix = [0, 1, 2].map((k) => fg[k]! * a + bg![k]! * (1 - a));
    const L1 = lum(mix), L2 = lum(bg);
    const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const large = size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700);
    // WCAG 1.4.3; Apple asks 3:1 for bold text at any size: such text is reported apart (standards.md, readable text)
    const bold = Number(s.fontWeight) >= 600;
    if (ratio < (large ? 3 : 4.5))
      out.push({ kind: bold && ratio >= 3 ? 'contrast (bold)' : 'contrast', where: name(t.el), detail: `«${t.text}» ${ratio.toFixed(2)}:1 (WCAG needs ${large ? 3 : 4.5}${bold && ratio >= 3 ? '; bold: meets Apple\'s 3:1' : ''})`, box: box(t) });
  }
  for (const e of all.filter((e) => e.matches('button, a[href], [role=button], [role=tab], input, select, textarea'))) {
    const x = e.getBoundingClientRect();
    if (x.width < 2 || !onTop(e, x.left + x.width / 2, x.top + x.height / 2) || e.closest(':disabled')) continue;
    // Apple: 44 x 44 by default, never under 28 x 28 (standards.md, tap targets)
    const small = Math.min(x.height, x.width);
    if (small < 44)
      out.push({ kind: small < 28 ? 'small target' : 'target under 44', where: name(e), detail: `${r2(x.width)}x${r2(x.height)} px («${(e.textContent ?? '').trim().slice(0, 16)}»)`, box: box({ l: x.left, r: x.right, t: x.top, b: x.bottom, el: e, kind: 'box' }) });
  }

  // one finding per thing: the same pair can be met from two roots
  const seen = new Set<string>();
  return out.filter((f) => !seen.has(f.kind + f.where + f.detail) && !!seen.add(f.kind + f.where + f.detail));
}
