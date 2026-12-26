import { isFlightActivity } from '@/lib/utils/time-zone/activity-time';

import AirportTime from './AirportTime';
import PlaceTime from './PlaceTime';

interface ActivityTimeProps {
  /** Category of the activity (`activity_type`). */
  activityType: string | null | undefined;
  /** Calendar day of the activity, YYYY-MM-DD. */
  date: string;
  /** Clock time at the place (HH:mm or HH:mm:ss). */
  time: string | null | undefined;
  /** IANA zone of the activity; null for old data (the stored time is shown). */
  zone?: string | null;
  /** Optional deadline on the same day, in the same zone (not shown for a flight). */
  deadlineTime?: string | null;
  className?: string;
}

/**
 * The time of a programme item, on the clock of its place. The line below a
 * flight also names the offset, because its two airports have their own zone.
 */
export default function ActivityTime({
  activityType,
  date,
  time,
  zone,
  deadlineTime,
  className,
}: ActivityTimeProps) {
  return isFlightActivity(activityType) ? (
    <AirportTime date={date} time={time} zone={zone} className={className} />
  ) : (
    <PlaceTime time={time} zone={zone} deadlineTime={deadlineTime} className={className} />
  );
}
