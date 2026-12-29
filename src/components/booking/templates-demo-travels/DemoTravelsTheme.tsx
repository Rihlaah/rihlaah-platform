// Demo Travel checkout template (the Noor look of test.demotravel.nl).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import type { CSSProperties } from 'react';

// Design tokens copied from the demotravel.nl globals.css (style B "Noor").
export const DTS_COLORS = {
  background: '#faf7f3',
  surface: '#f1ebe0',
  surfaceFrosted: 'rgba(241, 235, 224, 0.72)',
  headerGlass: 'rgba(255, 255, 255, 0.86)',
  navy: '#171b2e',
  gold: '#b8933f',
  goldHover: '#977632',
  goldActive: '#765c27',
  divider: 'rgba(23, 27, 46, 0.14)',
  muted: 'rgba(23, 27, 46, 0.55)',
  white: '#ffffff',
  error: '#b3261e',
  toggleOff: '#ced3e2',
  goldDark: '#977632',
  noticeBackground: '#fbf3e2',
  noticeBorder: '#e5c988',
  noticeText: '#55421c',
} as const;

// Noor radii by hierarchy: --radius-sm 12, --radius-md 20, --radius-lg 32.
export const DTS_RADII = { small: 12, medium: 20, large: 32, pill: 999 } as const;

// Noor --shadow-float, in a lighter and a regular strength.
export const DTS_SHADOWS = {
  small: '0 1px 2px rgba(23, 27, 46, 0.06)',
  medium: '0 1px 2px rgba(23, 27, 46, 0.06), 0 12px 32px -12px rgba(23, 27, 46, 0.18)',
} as const;

export const DTS_FONT_SIZES = {
  caption: 11,
  helper: 12,
  small: 13,
  base: 14,
  body: 15,
  total: 16,
  cardTitle: 20,
  pageTitle: 32,
} as const;

// The CSS variables come from DemoTravelsFonts.tsx.
export const DTS_FONT_FAMILIES = {
  heading: 'var(--font-dts-mona-sans), "Mona Sans", ui-sans-serif, system-ui, sans-serif',
  body: 'var(--font-dts-mona-sans), "Mona Sans", ui-sans-serif, system-ui, sans-serif',
  wordmark: 'var(--font-dts-oswald), "Oswald", sans-serif',
} as const;

// Mona Sans in its wide voice (width axis 118%, weight 560), as the Noor headings.
export const DTS_HEADING_STYLE: CSSProperties = {
  fontFamily: DTS_FONT_FAMILIES.heading,
  fontWeight: 560,
  fontStretch: '118%',
  lineHeight: 1.12,
  letterSpacing: '-0.015em',
  color: DTS_COLORS.navy,
};

export const DTS_UPPERCASE_LABEL_STYLE: CSSProperties = {
  fontSize: DTS_FONT_SIZES.caption,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
};

// .btn from demotravel.nl: Mona Sans 14px, 8.8px x 15.84px padding.
export const DTS_BUTTON_STYLE: CSSProperties = {
  fontFamily: DTS_FONT_FAMILIES.body,
  fontWeight: 560,
  fontSize: DTS_FONT_SIZES.base,
  lineHeight: 1.2,
  padding: '8.8px 15.84px',
};

// Static class strings (Tailwind only sees literal class names). Gold fill
// with the 600/700 shades on hover/active, cream label, pill radius.
export const DTS_PRIMARY_PILL_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-full bg-[#b8933f] text-[#171b2e] no-underline transition-colors hover:bg-[#d1ac5f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8933f] active:bg-[#977632] disabled:cursor-not-allowed disabled:opacity-45';

export const DTS_SECONDARY_PILL_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-full border border-[rgba(23,27,46,0.14)] text-[#171b2e] no-underline transition-colors hover:bg-[rgba(23,27,46,0.07)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8933f] active:bg-[rgba(23,27,46,0.14)]';

export const DTS_BLOCK_BUTTON_CLASS =
  'mt-[8.8px] inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-0 bg-[#b8933f] text-[#171b2e] transition-colors hover:bg-[#d1ac5f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8933f] active:bg-[#977632] disabled:cursor-not-allowed disabled:opacity-45';

// .btn-ghost: gold text, tight inline padding, faint gold hover wash.
export const DTS_GHOST_BUTTON_CLASS =
  'inline-flex cursor-pointer items-center gap-1.5 self-start rounded-2xl border-0 bg-transparent px-[4.4px] py-[8.8px] text-[#b8933f] transition-colors hover:bg-[rgba(184,147,63,0.1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8933f] active:bg-[rgba(184,147,63,0.18)]';

// .checkout-input: white field, 1px divider border, 8px radius, 14px text.
export const DTS_INPUT_CLASS =
  'w-full rounded-xl border border-[rgba(23,27,46,0.14)] bg-white px-3 py-2.5 text-[14px] text-[#171b2e] placeholder:text-[rgba(23,27,46,0.4)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#b8933f]';

// The Noor page is flat cream (--bg); no haze behind the content.
export const DTS_PAGE_HAZE = 'none';

export const DTS_CONTENT_MAX_WIDTH = { narrow: 760, wide: 1180 } as const;
