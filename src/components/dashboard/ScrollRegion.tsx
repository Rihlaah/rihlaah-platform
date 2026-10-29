import { scrollRegionProps } from '@/components/dashboard/DashboardTable';

import type { ReactNode } from 'react';

interface ScrollRegionProps {
  /** Dutch accessible name; keyboard users reach the scroll area by Tab (axe scrollable-region-focusable). */
  label: string;
  children: ReactNode;
}

/** Horizontally scrollable wrapper for a wide table that stays reachable by keyboard. */
export default function ScrollRegion({ label, children }: ScrollRegionProps) {
  return (
    <div className="overflow-x-auto" {...scrollRegionProps(label)}>
      {children}
    </div>
  );
}
