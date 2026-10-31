// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { Cinzel, Oswald, Work_Sans } from 'next/font/google';

// Self-hosted at build time by next/font, so the CSP's font-src 'self'
// covers them. The variable names are what DTS_FONT_FAMILIES references.
const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-dts-cinzel',
});

const workSans = Work_Sans({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-dts-work-sans',
});

const oswald = Oswald({
  subsets: ['latin'],
  weight: ['500', '700'],
  display: 'swap',
  variable: '--font-dts-oswald',
});

// Applied on the template root so every descendant can use the font vars.
export const DEMO_TRAVELS_FONT_VARIABLES = `${cinzel.variable} ${workSans.variable} ${oswald.variable}`;
