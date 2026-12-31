'use client';

import Image from 'next/image';

import type { OverviewAirlineView } from '@/lib/services/hajj-overview/overview-section-view';

const LOGO_SIZE = 22;

// The airline's name, with its logo in front when it has one. The logo is decoration: the name
// says it all. `unoptimized`: a small square file that is served as it is stored.
export default function AirlineName({ airline }: { airline: OverviewAirlineView }) {
  if (!airline.logo) {
    return airline.name;
  }
  return (
    <span className="hajj-packages__airline">
      <Image src={airline.logo} alt="" width={LOGO_SIZE} height={LOGO_SIZE} unoptimized />
      {airline.name}
    </span>
  );
}
