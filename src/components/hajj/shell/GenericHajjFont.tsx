import { Roboto } from 'next/font/google';

// The font of the default booking page (PublicBookingPage.tsx loads the same Roboto).
export const genericHajjFont = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});
