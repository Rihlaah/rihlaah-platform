export const DT_COLORS = {
  dark: '#231F20',
  gold: '#D1B252',
  goldLight: '#E9D9A9',
  cream: '#FCF8EA',
  creamDeep: '#F2ECD7',
  green: '#2BCF94',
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
