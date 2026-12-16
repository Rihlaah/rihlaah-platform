'use client';

import { useTranslations } from 'next-intl';

import { describeActivityTime, isFlightActivity } from '@/lib/utils/time-zone/activity-time';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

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
 * The time of a programme item. A flight keeps the clock of its airport, with
 * a small muted line that names the offset (hidden on a device in that zone);
 * every other activity is shown on the clock of the device.
 */
export default function ActivityTime({
  activityType,
  date,
  time,
  zone,
  deadlineTime,
  className,
}: ActivityTimeProps) {
  const deviceZone = useDeviceTimeZone();
  const translate = useTranslations('trips.timeZone');
  if (!isFlightActivity(activityType)) {
    return (
      <PlaceTime
        date={date}
        time={time}
        zone={zone}
        deadlineTime={deadlineTime}
        className={className}
      />
    );
  }
  const view = describeActivityTime({ activityType, date, time, zone, deviceZone, translate });
  return (
    <span className={className} data-testid="airport-time">
      <bdi dir="ltr" data-testid="airport-time-value">
        {view.time}
      </bdi>
      {view.zoneLine ? (
        <span className="block text-xs font-normal text-gray-600" data-testid="airport-time-line">
          {view.zoneLine}
        </span>
      ) : null}
    </span>
  );
}
