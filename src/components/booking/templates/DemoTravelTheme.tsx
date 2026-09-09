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
  checkIdle: '#E9D9A9', // unchecked custom checkbox / radio square
  rule: '#808080', // 2px separator inside the totals box
} as const;

// Elementor page container on the reference site: 1400px of content at most
// inside a 50px gutter (1340px of content at 1440px wide) — card #198.
export const DT_CONTAINER = 'mx-auto w-full max-w-[1500px] px-5 lg:px-[50px]';

// Loop-item card shadow (room / extras cards) and its offset sibling used by
// the persons rows and the "Uw selectie" panel.
export const DT_CARD_SHADOW = '0px 0px 93px 10px rgba(0,0,0,0.05)';
export const DT_CARD_SHADOW_OFFSET = '4px 4px 93px 10px rgba(0,0,0,0.05)';
export const DT_PANEL_SHADOW = '4px 4px 93px 10px rgba(0,0,0,0.09)';

// Global .elementor-button token: radius 15px, padding 15px 25px, 18px / 500 /
// 0.01em, no hover color change -- just a float lift.
export const DT_BUTTON_CLASS =
  'rounded-[15px] px-[25px] py-[15px] text-[18px] leading-[18px] font-medium tracking-[0.01em] text-white transition-transform duration-200 hover:-translate-y-0.5';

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
