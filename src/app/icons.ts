/**
 * (F25) BabyLog's own icons, drawn by the owner with an image model (`docs/design/icons/`). The app keeps the emoji as its
 * key everywhere: what is stored (a medicine's icon, the tummy icon), the copied texts and the tests all stay emoji, and only
 * the screen draws the icon (`Emo`). An emoji with no drawn icon yet shows as itself: the iOS emoji is the default for a new
 * feature, and the emoji goes to the missing list in `docs/design/icons/INVENTORY.md` (a unit test holds the two together).
 */

/** The drawn files: `src/app/icons/<id>.webp`, 120 px, made from the 512 px sources by `scripts/icons-build.ts`. */
const FILES = import.meta.glob('./icons/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** The icon of each emoji (written without U+FE0F; `iconKey` drops it). One emoji, one default icon. */
export const EMOJI_ICON: Readonly<Record<string, string>> = {
  // batch 1: the logging buttons
  '🤱': 'nursing_left', // the right side is the same picture mirrored (owner)
  '💧': 'pee',
  '💩': 'poop',
  '🌙': 'sleep',
  '☀': 'vitamin_d', // the wake-up's sun is the variant 'wake'
  '🍼': 'bottle', // formula is the variant 'formula'
  '💊': 'medicine',
  '🦭': 'tummy',
  '📝': 'note',
  // batch 2: tabs and screens
  '🏠': 'tab_home',
  '📋': 'tab_history',
  '☁': 'privacy_where', // (consent, batch 10) only the privacy page's cloud card
  '📊': 'tab_summary',
  '⚙': 'tab_settings',
  '👤': 'family',
  '🐞': 'bug',
  '🛠': 'advanced',
  '📅': 'calendar',
  '💡': 'idea',
  '💬': 'chat',
  '🙈': 'hide',
  // batch 3
  '👥': 'parents',
  '🎉': 'celebrate',
  '🎙': 'siri',
  '🌱': 'sprout',
  '❓': 'question',
  '🗑': 'trash',
  // batch 4: the parents' choices (medicines, tummy time)
  '🐢': 'turtle',
  '🐸': 'frog',
  '🐛': 'caterpillar',
  '🐻': 'bear',
  '🧸': 'teddy',
  '🍓': 'strawberry',
  '🍊': 'orange',
  '🫐': 'blueberries',
  '🍋': 'lemon',
  '🌸': 'blossom',
  '🌼': 'daisy',
  '⭐': 'star',
  '🌈': 'rainbow',
  '🐣': 'chick',
  '🦄': 'unicorn',
  '🎈': 'balloon',
  '🍀': 'clover',
  '🧴': 'lotion',
  '🥄': 'spoon',
  '🩹': 'bandage',
  '🌡': 'thermometer',
  // batch 6: added by later features (F27's welcome, the Insights notes)
  '👶': 'welcome',
  '👋': 'hello',
  'ℹ': 'info',
  // batch 9 (owner, 15 Dec): pumping, three drawings a phone picks from (the emoji are only keys: no emoji is a pump)
  '🫙': 'pump_a',
  '🥛': 'pump_b',
  '🫗': 'pump_c',
};

/**
 * Where one emoji has two drawings: 'wake' (the sun of waking up, not vitamin D's), 'formula' (the formula bottle) and
 * 'right' (nursing on the right: the left picture mirrored), and (owner, 13 Dec) 'supplements': the category "תוספים ותרופות"
 * (a dropper; the capsule stays the icon a parent may choose for one medicine). Until `supplements.webp` is drawn the
 * category shows the capsule. (owner, 14 Dec) 'carers': the heading "מטפלים ובייביסיטר" a changing bag with a bottle and a
 * pacifier, batch 8's b2); without `carers.webp` it would show the swaddled baby.
 */
export type IconVariant = 'wake' | 'formula' | 'right' | 'supplements' | 'carers' | 'pair' | PrivacyIcon;
/**
 * (consent, owner 20 Dec) the privacy page's own drawings (batch 10, none reusing an icon the app shows elsewhere): each
 * stands in as its emoji until its file is drawn.
 */
export type PrivacyIcon = 'privacy' | 'privacy_purpose' | 'privacy_where' | 'privacy_who' | 'privacy_maker' | 'privacy_rights' | 'privacy_medical';

/** (F30) the drawings shown mirrored for the right side: nursing, and every pumping drawing */
const MIRRORED = (id: string) => id === 'nursing_left' || id.startsWith('pump_');

export const iconKey = (emoji: string): string => emoji.replace(/\uFE0F/g, '');

export function iconUrl(id: string): string | undefined {
  return FILES[`./icons/${id}.webp`];
}

/** The drawn icon of one emoji, or null when it has none (it then shows as the emoji). */
export function iconOf(emoji: string, v?: IconVariant): { id: string; url: string; mirror: boolean } | null {
  const key = iconKey(emoji);
  let id = EMOJI_ICON[key];
  if (!id) return null;
  if (v?.startsWith('privacy') && iconUrl(v)) id = v; // (consent) a privacy card's own drawing
  if (v === 'wake' && id === 'vitamin_d') id = 'wake';
  if (v === 'formula' && id === 'bottle') id = 'formula';
  if (v === 'supplements' && id === 'medicine' && iconUrl('supplements')) id = 'supplements';
  if (v === 'carers' && id === 'welcome' && iconUrl('carers')) id = 'carers';
  const url = iconUrl(id);
  return url ? { id, url, mirror: v === 'right' && MIRRORED(id) } : null;
}

const KEYS = Object.keys(EMOJI_ICON).sort((a, b) => b.length - a.length);
const SPLIT = new RegExp(`((?:${KEYS.join('|')})\\uFE0F?)`, 'u');

/** A text cut into plain parts and drawn emoji (odd indexes are the emoji with an icon). */
export function splitIcons(text: string): string[] {
  return text.split(SPLIT);
}
