import './globals.css';

import { Geist, Geist_Mono } from 'next/font/google';
import { connection } from 'next/server';

import { Toaster } from 'sonner';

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

export const metadata: Metadata = {
  title: 'Rihlaah',
  description: 'Your Rihlah, Guided with Sakinah',
  icons: {
    icon: '/logos/r-logo.png?v=2',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Opts every route into dynamic rendering, which the nonce-based CSP in
  // src/middleware.ts requires. A prerendered page is built without a request,
  // so its inline scripts would carry no nonce and the per-request policy would
  // block them — a blank page instead of a hydrated one.
  await connection();

  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <Providers>{children}</Providers>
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
      </body>
    </html>
  );
}
