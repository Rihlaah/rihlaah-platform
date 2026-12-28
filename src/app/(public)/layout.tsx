import CookieConsent from '@/components/consent/CookieConsent';

import type { ReactNode } from 'react';

// Card #670: every public booking, payment and Hajj page asks for consent.
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <CookieConsent />
    </>
  );
}
