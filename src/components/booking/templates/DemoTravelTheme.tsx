// Palette lifted from the celebrityhajj.nl design spec (card #185). `green` is
// kept ONLY for the "5 sterren" rating star (spec §8.3) — every other former
// green accent (checkmarks, links) is gold on the reference site.
export const DT_COLORS = {
  dark: '#231F20', // headings, dark body text
  muted: '#6A6965', // default body copy / muted labels
  gold: '#D2B252', // primary accent: buttons, checkmarks, links, focus borders
  goldDark: '#BF9E39', // secondary accent (footer divider, price-list emphasis)
  phoneStroke: '#BF9E3A', // exact stroke hex the site uses for the phone icon
  cream: '#FCF8EA', // page background
  creamDeep: '#F2ECD7', // announcement bar + phone pill background
  creamPale: '#FCF9EF', // header 2nd row / footer / input background
  white: '#FFFFFF',
  green: '#2BCF94', // "5 sterren" rating star ONLY — do not reuse elsewhere
  hairline: '#0000001A', // thin neutral divider between flight-card rows
  /** @deprecated soft interim border tint; being phased out card-by-card in favor
   * of the spec's actual treatment (shadow cards, dashed pattern, gold focus). */
  goldLight: '#E9D9A9',
} as const;

export const DT_ASSETS = '/checkout-templates/demo-travel';

export const DT_GALLERY = [1, 2, 3, 4, 5, 6].map((index) => `${DT_ASSETS}/gallery-${index}.jpg`);

export const DT_ROOM_FALLBACKS = [
  `${DT_ASSETS}/room-1.jpg`,
  `${DT_ASSETS}/room-2.jpg`,
  `${DT_ASSETS}/room-3.jpg`,
];

const EXTRA_IMAGE_KEYWORDS: Array<{ keywords: string[]; image: string }> = [
  { keywords: ['diner', 'dinner', 'maaltijd'], image: `${DT_ASSETS}/extra-diner.png` },
  { keywords: ['babybed', 'baby'], image: `${DT_ASSETS}/extra-babybed.webp` },
  { keywords: ['paspoort', 'passport', 'visum'], image: `${DT_ASSETS}/extra-passport.png` },
];

export function resolveExtraFallbackImage(extraName: string | undefined): string | null {
  if (!extraName) {
    return null;
  }
  const lower = extraName.toLowerCase();
  const match = EXTRA_IMAGE_KEYWORDS.find(({ keywords }) =>
    keywords.some((keyword) => lower.includes(keyword)),
  );
  return match?.image ?? null;
}
