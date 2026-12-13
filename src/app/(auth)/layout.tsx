import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';

import type { ReactNode } from 'react';

// Card #703: every sign-in page (login, password reset, activation, e-mail
// links, organisation picker) offers the language choice in the top corner;
// `end-4` puts it on the left in Arabic.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="fixed end-4 top-4 z-40">
        <LanguageSwitcher />
      </div>
      {children}
    </>
  );
}
