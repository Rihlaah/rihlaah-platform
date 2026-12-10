import HajjSectionNav from '@/components/hajj/seasons/HajjSectionNav';

import type { ReactNode } from 'react';

// Card #683: the sub-navigation of the Hajj section (Aanmeldingen / Seizoenen).
export default function HajjSectionLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <HajjSectionNav />
      {children}
    </>
  );
}
