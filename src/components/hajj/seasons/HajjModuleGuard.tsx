'use client';

import { notFound } from 'next/navigation';

import { useHajjModuleState } from '@/hooks/useHajjModuleEnabled';

import HajjSectionNav from './HajjSectionNav';

import type { ReactNode } from 'react';

// Card #683: one guard for the whole Hajj section. While the module flag is loading nothing of the
// section renders (so no Hajj data is read); with the module off every Hajj URL is a normal not-found,
// without the tabs or any form.

function SectionLoading() {
  return (
    <div role="status" aria-label="Laden" className="animate-pulse">
      <div className="h-12 border-b border-gray-200 bg-white" />
    </div>
  );
}

export default function HajjModuleGuard({ children }: { children: ReactNode }) {
  const moduleState = useHajjModuleState(true);
  if (moduleState === 'loading') {
    return <SectionLoading />;
  }
  if (moduleState === 'off') {
    notFound();
  }
  return (
    <>
      <HajjSectionNav />
      {children}
    </>
  );
}
