import HajjModuleGuard from '@/components/hajj/seasons/HajjModuleGuard';
import OrganizerHeader from '@/components/layout/OrganizerHeader';

import type { ReactNode } from 'react';

// Card #683: the frame of the Hajj section: organiser header, then, behind the module guard, the sub-navigation
// (Aanmeldingen / Seizoenen) and the page. The pages render only their own content.
export default function HajjSectionLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="hadj" />
      <HajjModuleGuard>{children}</HajjModuleGuard>
    </div>
  );
}
