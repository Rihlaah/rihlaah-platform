import IdleSessionTracker from '@/components/auth/IdleSessionTracker';

import type { ReactNode } from 'react';

// Every signed-in page lives under /dashboard: one tracker here keeps the
// idle limit (8 hours without activity) for all of them.
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <IdleSessionTracker />
      {children}
    </>
  );
}
