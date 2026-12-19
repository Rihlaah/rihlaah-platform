// Demo Travel checkout template: the trip tile above the steps (photo, name, dates, duration, price from).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import Image from 'next/image';

import { formatDateDutch } from '@/lib/utils/date-utils';

import { Icon } from './DemoTravelsIcons';

export interface DemoTravelsTripHeaderProps {
  tripName: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  imageUrl: string | null;
  // nl-NL whole euros without the sign ("2.395"); shown only when a room is priced.
  formattedPrice: string;
  hasPricedRooms: boolean;
}

export function buildTripDatesLabel(startDate: string, endDate: string): string {
  return `${formatDateDutch(startDate)} – ${formatDateDutch(endDate)}`;
}

export default function DemoTravelsTripHeader(props: DemoTravelsTripHeaderProps) {
  return (
    <div className="trip-tile">
      {props.imageUrl && (
        <Image
          className="trip-tile__thumb"
          src={props.imageUrl}
          alt=""
          width={640}
          height={640}
          quality={90}
        />
      )}
      <div className="trip-tile__body">
        <h1 className="trip-tile__name h2">{props.tripName}</h1>
        <ul className="trip-tile__facts">
          <li className="trip-tile__fact">
            <Icon name="calendar" />
            <span>{buildTripDatesLabel(props.startDate, props.endDate)}</span>
          </li>
          <li className="trip-tile__fact">
            <Icon name="clock" />
            <span>{props.durationDays} dagen</span>
          </li>
          {props.hasPricedRooms && (
            <li className="trip-tile__fact trip-tile__price">
              <span>Vanaf € {props.formattedPrice} p.p.</span>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
