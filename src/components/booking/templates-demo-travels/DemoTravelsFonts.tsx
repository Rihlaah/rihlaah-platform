// Demo Travel checkout template (the Noor look of test.demotravel.nl).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { Mona_Sans, Oswald } from 'next/font/google';

// Self-hosted at build time by next/font, so the CSP's font-src 'self'
// covers them. The variable names are what DTS_FONT_FAMILIES references.
// One family, two voices: the display voice uses the width axis (font-stretch 118%).
const monaSans = Mona_Sans({
  subsets: ['latin'],
  axes: ['wdth'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-dts-mona-sans',
});

// The wordmark only.
const oswald = Oswald({
  subsets: ['latin'],
  weight: ['500', '700'],
  display: 'swap',
  variable: '--font-dts-oswald',
});

// Applied on the template root so every descendant can use the font vars.
export const DEMO_TRAVEL_FONT_VARIABLES = `${monaSans.variable} ${oswald.variable}`;
