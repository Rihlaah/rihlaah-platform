// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { formatDateDutch } from '@/lib/utils/date-utils';

import { DTS_COLORS, DTS_FONT_SIZES } from './DemoTravelsTheme';
import { DemoTravelsHeading } from './DemoTravelsUi';

export interface DemoTravelsTripHeaderProps {
  tripName: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  // nl-NL whole euros without the sign ("2.395"); empty when no room is priced.
  formattedPrice: string;
  hasPricedRooms: boolean;
}

// "20 december 2026 – 29 december 2026 · 10 dagen · Vanaf € 2.395 p.p."
export function buildTripMetaLine(props: DemoTravelsTripHeaderProps): string {
  const parts = [
    `${formatDateDutch(props.startDate)} – ${formatDateDutch(props.endDate)}`,
    `${props.durationDays} dagen`,
  ];
  if (props.hasPricedRooms) {
    parts.push(`Vanaf € ${props.formattedPrice} p.p.`);
  }
  return parts.join(' · ');
}

// The checkout's page title: trip name over a muted meta line, no image.
export default function DemoTravelsTripHeader(props: DemoTravelsTripHeaderProps) {
  return (
    <div className="mb-7">
      <DemoTravelsHeading>{props.tripName}</DemoTravelsHeading>
      <p className="m-0" style={{ fontSize: DTS_FONT_SIZES.base, color: DTS_COLORS.muted }}>
        {buildTripMetaLine(props)}
      </p>
    </div>
  );
}
