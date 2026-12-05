// Palette lifted from the celebrityhajj.nl design spec (card #185). `green` is
// kept ONLY for the "5 sterren" rating star (spec §8.3) — every other former
// green accent (checkmarks, links) is gold on the reference site.
export const CHH_COLORS = {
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
export const CHH_CONTAINER = 'mx-auto w-full max-w-[1500px] px-5 lg:px-[50px]';

// The reference checkout page uses the same 1400px cap but only a 20px
// gutter, so its cards run from x=20 to x=1420 at 1440px wide (card #223).
export const CHH_CHECKOUT_CONTAINER = 'mx-auto w-full max-w-[1440px] px-5';

// Loop-item card shadow (room / extras cards) and its offset sibling used by
// the persons rows and the "Uw selectie" panel.
export const CHH_CARD_SHADOW = '0px 0px 93px 10px rgba(0,0,0,0.05)';
export const CHH_CARD_SHADOW_OFFSET = '4px 4px 93px 10px rgba(0,0,0,0.05)';
export const CHH_PANEL_SHADOW = '4px 4px 93px 10px rgba(0,0,0,0.09)';

// Every card on the reference checkout page (details form, "Je boeking",
// discount code, payment) shares one soft glow: 10px radius, this shadow,
// 50px padding with 70px at the bottom (cards #223-#226); 20px all round
// below the 768px mobile breakpoint (card #236).
export const CHH_CHECKOUT_CARD_SHADOW = '0px 0px 75px -10px rgba(0,0,0,0.07)';
export const CHH_CHECKOUT_CARD_CLASS =
  'rounded-[10px] bg-white p-5 md:px-[30px] md:pt-[30px] md:pb-[40px] lg:px-[50px] lg:pt-[50px] lg:pb-[70px]';

// Global .elementor-button token: radius 15px, padding 15px 25px, 18px / 500 /
// 0.01em, no hover color change -- just a float lift. Below the 768px mobile
// breakpoint it is 16px with 20px side padding (card #234).
export const CHH_BUTTON_CLASS =
  'rounded-[15px] px-5 py-[15px] text-[16px] leading-[16px] font-medium tracking-[0.01em] text-white transition-transform duration-200 hover:-translate-y-0.5 md:px-[25px] md:text-[18px] md:leading-[18px]';

export interface NavLinkItem {
  label: string;
  href: string;
}

// Lives here, not in the 'use client' Header: server components (the 404) read
// its value, and a runtime import from a client module is only a reference.
export const HOME_LINK: NavLinkItem = { label: 'Home', href: 'https://celebrityhajj.nl/' };

export const CHH_ASSETS = '/checkout-templates/celebrity-holidays-hadj';

// Photos of the Hajj page (card #683): the same pictures as the "Over ons" hero and
// the "Celebrity Hajj 25 jaar pelgrimsreizen" block on celebrityhajj.nl.
export const CHH_HAJJ_PHOTOS = {
  hero: [
    {
      src: `${CHH_ASSETS}/hajj-hero-1.jpg`,
      alt: 'Minaret met een groene spits tegen een blauwe lucht',
    },
    {
      src: `${CHH_ASSETS}/hajj-hero-2.jpg`,
      alt: 'Binnenkant van een moskee met een koepel en een kroonluchter',
    },
    {
      src: `${CHH_ASSETS}/hajj-hero-3.jpg`,
      alt: 'Geborduurd sierwerk met Arabische kalligrafie',
    },
  ],
  help: {
    src: `${CHH_ASSETS}/hajj-help.jpg`,
    alt: 'Pelgrim in witte ihram-kleding voor de Kaaba',
  },
} as const;

// Cream band behind the Hajj hero: the same slanted PNG as the booking pages (bg-product.png,
// 1740x428), anchored at the bottom of the hero; a flat cream layer fills the part above it
// (24vw is a hair under the image height at any width, so the layers overlap instead of leaving a gap).
export const CHH_HAJJ_HERO_BAND = {
  backgroundImage: `url(${CHH_ASSETS}/bg-product.png), linear-gradient(${CHH_COLORS.creamPale}, ${CHH_COLORS.creamPale})`,
  backgroundPosition: 'bottom center, top',
  backgroundRepeat: 'no-repeat',
  backgroundSize: '100% auto, 100% max(0px, calc(100% - 24vw))',
} as const;

// Mosaic of celebrityhajj.nl/on-tour/ (Elementor container "Group-1000005973.jpg": top center,
// cover). Our section is taller than the site's, so the width stays the page width (at least 900 px)
// and the pale cream below the picture matches its edge.
export const CHH_HAJJ_MOSAIC = {
  backgroundColor: CHH_COLORS.creamPale,
  backgroundImage: `url(${CHH_ASSETS}/hajj-mosaic.jpg)`,
  backgroundPosition: 'top center',
  backgroundRepeat: 'no-repeat',
  backgroundSize: 'max(100%, 900px) auto',
} as const;

export const CHH_GALLERY = [1, 2, 3, 4, 5, 6].map((index) => `${CHH_ASSETS}/gallery-${index}.jpg`);

export const CHH_ROOM_FALLBACKS = [
  `${CHH_ASSETS}/room-1.jpg`,
  `${CHH_ASSETS}/room-2.jpg`,
  `${CHH_ASSETS}/room-3.jpg`,
];

const EXTRA_IMAGE_KEYWORDS: Array<{ keywords: string[]; image: string }> = [
  { keywords: ['diner', 'dinner', 'maaltijd'], image: `${CHH_ASSETS}/extra-diner.png` },
  { keywords: ['babybed', 'baby'], image: `${CHH_ASSETS}/extra-babybed.webp` },
  { keywords: ['paspoort', 'passport', 'visum'], image: `${CHH_ASSETS}/extra-passport.png` },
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
