'use client';

import Image from 'next/image';

import type { OverviewAirlineView } from '@/lib/services/hajj-overview/overview-section-view';

const LOGO_SIZE = 28;

// The airline as its logo alone; the name is the logo's text for screen readers and on hover.
// An airline without a logo shows its name. `unoptimized`: a small file that is served as it is stored.
export default function AirlineName({ airline }: { airline: OverviewAirlineView }) {
  if (!airline.logo) {
    return airline.name;
  }
  return (
    <span className="hajj-packages__airline">
      <Image
        src={airline.logo}
        alt={airline.name}
        title={airline.name}
        width={LOGO_SIZE}
        height={LOGO_SIZE}
        unoptimized
      />
    </span>
  );
}
