import './globals.css';

import { Geist, Geist_Mono, Noto_Sans_Arabic } from 'next/font/google';
import { connection } from 'next/server';
import { NextIntlClientProvider } from 'next-intl';

import { Toaster } from 'sonner';

import { directionOf } from '@/lib/i18n/locale-registry';
import { getAppLocale } from '@/lib/i18n/server/app-locale';
import AppVersionFooterGate from '@/components/layout/AppVersionFooterGate';

import Providers from './providers';

import type { Metadata } from 'next';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  preload: false,
});

// Card #703: Arabic script for the Arabic UI. Only downloaded when Arabic text
// renders (preload off); globals.css applies it under :lang(ar).
const notoSansArabic = Noto_Sans_Arabic({
  variable: '--font-arabic',
  subsets: ['arabic'],
  preload: false,
});

// Vercel sets VERCEL_ENV=production only for the promoted app.rihlaah.com
// deployment. Develop and staging land as preview deployments, so they — and
// local dev — get the TESTING mark, which makes the environment obvious from
// the browser tab alone.
const brandIcon =
  process.env.VERCEL_ENV === 'production'
    ? '/logos/rihlaah-icon.png'
    : '/logos/rihlaah-icon-testing.png';

export const metadata: Metadata = {
  title: 'Rihlaah',
  description: 'Your Rihlah, Guided with Sakinah',
  icons: {
    icon: brandIcon,
    shortcut: brandIcon,
    apple: brandIcon,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Opts every route into dynamic rendering, which the nonce-based CSP in
  // src/proxy.ts requires. A prerendered page is built without a request,
  // so its inline scripts would carry no nonce and the per-request policy would
  // block them — a blank page instead of a hydrated one.
  await connection();
  // Card #703: the active language sets lang and dir; client components get
  // the messages through NextIntlClientProvider (it inherits them here).
  const locale = await getAppLocale();
  const fontVariables = `${geistSans.variable} ${geistMono.variable} ${notoSansArabic.variable}`;

  return (
    <html lang={locale} dir={directionOf(locale)}>
      <body className={`${fontVariables} antialiased`}>
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
          <AppVersionFooterGate />
          <Toaster
            position="bottom-center"
            visibleToasts={1}
            expand={true}
            toastOptions={{
              unstyled: true, // Zorgt dat we volledige controle hebben
              classNames: {
                // Dit is de wrapper om jouw ErrorToast heen (de <li> tag)
                // We forceren hier dat hij de breedte van het scherm pakt
                toast: 'w-full flex justify-center !bg-transparent !border-none !shadow-none',
              },
              style: {
                width: '100%', // Forceer container breedte
                maxWidth: '100vw', // Geen restrictie van de library
              },
            }}
          />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
