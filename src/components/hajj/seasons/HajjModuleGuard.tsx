'use client';

import { notFound, usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HAJJ_TRIPS_PATH } from '@/lib/utils/hajj-dashboard-paths';
import { useHajjModuleState } from '@/hooks/useHajjModuleEnabled';

import HajjSectionNav from './HajjSectionNav';

import type { ReactNode } from 'react';

// Card #683: one guard for the whole Hajj section. While the module flag is loading nothing of the
// section renders (so no Hajj data is read); with the module off every Hajj URL is a normal not-found,
// without the tabs or any form.
// Card #766: except the Hajj trips of an organisation that still has them, which stay readable.

function SectionLoading() {
  const translate = useTranslations('hajj');
  return (
    <div role="status" aria-label={translate('loading')} className="animate-pulse">
      <div className="h-12 border-b border-gray-200 bg-white" />
    </div>
  );
}

export default function HajjModuleGuard({ children }: { children: ReactNode }) {
  const moduleState = useHajjModuleState(true);
  const pathname = usePathname();
  if (moduleState === 'loading') {
    return <SectionLoading />;
  }
  const readOnly = moduleState === 'read-only';
  if (moduleState === 'off' || (readOnly && pathname !== HAJJ_TRIPS_PATH)) {
    notFound();
  }
  return (
    <>
      <HajjSectionNav tripsOnly={readOnly} />
      {children}
    </>
  );
}
