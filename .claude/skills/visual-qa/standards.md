# Design standards the visual QA goes by

The owner's rule (13 Dec 2026): follow the standards of the experts, not taste invented here. Each rule below names its
source, read on 13 Dec 2026 (the pages themselves, or the systems' published code where the page would not load). When a
finding or a proposal cites a rule, cite its source too. Re-read a source before relying on a number that may have changed.

## Alignment
1. **Inside one rounded card: one start line.** Text, icons and fields inside a card start on one line, the card's padding
   in from its edge. Material 3 cards: 12 dp corners, 16 dp left / right padding, "label text alignment: start-aligned"
   (m3.material.io/components/cards/specs). Apple: "Align elements to make them easier to scan, and use indentation to
   convey hierarchy ... People assume that aligned items are related to each other, and conversely, they perceive indented
   items as subordinate to the item they follow" (HIG, Layout).
2. **A heading, note or count that belongs to a card (above or below it, outside it) starts on the text line INSIDE that
   card**, not on the card's edge and not a few pixels in. Apple's inset grouped lists (rounded sections): "the section
   headers in a list should be aligned with the content in the list rows. This has been updated in iOS 15 for SwiftUI to
   match how UITableView section headers were being aligned" (accepted answer, developer.apple.com/forums/thread/686008;
   SwiftUI's inset grouped style draws one continuous background from the header, around the rows, to the footer). Material
   3 text fields: the supporting text under the rounded field starts 16 dp in, like the text inside it (left / right padding
   16 dp, m3.material.io/components/text-fields/specs; tokens `leading-space` and `supporting-text-leading-space` both 16px
   in `@material/web`).
3. **Page level (the screen's title, the back link, an intro under the title) starts at the screen margin**, the line the
   cards' edges stand on (Apple's large title and the inset grouped sections share the leading margin; NN/g "Using Grids
   in Interface Designs": content is aligned to the grid's columns and margins).
4. **A label above a field (and a hint under it) starts at the field's edge**, with no inset: GOV.UK (`.govuk-label`,
   `.govuk-hint`: only a bottom margin), IBM Carbon (`--label`: only `margin-block-end`), Shopify Polaris (label and help
   text: no inline padding), all read in their published CSS. Inside a card that edge is the card's text line (rule 1).
   NN/g "Proximity": a small gap between a label and its field, a larger one before the next pair.
5. Centred content is exempt (centred titles, a tile's icon over its label).
6. Indentation is a signal: indent only to show that something is subordinate (HIG Layout); a 2 to 6 px offset reads as
   a mistake, never as hierarchy.

## Readable text
- **Size:** iOS default 17 pt, minimum 11 pt (HIG Typography and Accessibility, "Minimum size"). Nothing a parent must
  read below 11 px. Decorative glyphs (the tummy dots, a chevron) are not text.
- **Contrast:** WCAG 2.2 SC 1.4.3 (level AA): 4.5:1, large text 3:1 (24 px, or 18.66 px bold). Apple (HIG Accessibility):
  4.5:1 up to 17 pt, 3:1 from 18 pt, and 3:1 for bold text at any size. The app is a web page on an iPhone: meet WCAG; a
  bold label that fails WCAG but meets Apple's 3:1 is reported as such, not as a failure. "Check the minimum contrast in both
  light and dark appearances"; where the default cannot meet it, Apple asks for a higher-contrast scheme instead.

## Tap targets
- Apple: default 44 x 44 pt, minimum 28 x 28 pt (HIG Accessibility, "Minimum control size"). Material 3: at least 48 x 48
  dp ("iOS recommends 44 x 44", m3.material.io foundations/designing/structure). WCAG 2.2 SC 2.5.8 (AA): at least 24 x 24
  CSS px. The app's rule: 44 where there is room; never under 28; the main Home buttons keep 56 (features skill).

## In this app (built 13 Dec 2026, the end of `src/app/styles.css`; tested in `e2e/standards.spec.ts`)
- Cards stand 16 px from the screen's edge; the page title, the back link and Settings' list sit on that edge.
- Summary: every card's text 30 px in (tables 16 + 14; the timeline 14 padding; the counts 13 + 1 border) and every heading
  and note of the week on it. Visit: 33 (16 + 1 border). Settings sections: rows, headings and fields on the section's
  padding (no extra 2 px). Windows: labels flush with their fields.
- Grey text `--muted`: by day `#6e687d` (4.5:1 or more on every day surface; was `#8c8698`, 3.5:1), at night `#907959`
  (4.57:1 on the cards; was 4.21). The red night tint stays dim on purpose (it exists to be dim).
- Kept, measured against the rules: the bold labels in each kind's colour (3.4 to 4.5:1, meet Apple's 3:1 for bold); the
  29 px time chips and the 37 to 41 px chips and buttons (over Apple's 28 minimum; 44 would push the windows past 560 high);
  the "הנקה הבאה" tag at 11 px with no vertical padding at 560 high (12 px of room above the icon).

## Sources (allowed in the session's network since 13 Dec 2026)
developer.apple.com (HIG pages as JSON: `/tutorials/data/design/human-interface-guidelines/<page>.json`), m3.material.io
(rendered by the browser: the site is built in JavaScript), www.nngroup.com, www.w3.org (WCAG 2.2 Understanding),
carbondesignsystem.com, polaris.shopify.com, atlassian.design, fluent2.microsoft.design, design-system.service.gov.uk,
web.dev; the systems' code through npm (`@material/web`, `@shopify/polaris`, `govuk-frontend`, `@carbon/styles`).
