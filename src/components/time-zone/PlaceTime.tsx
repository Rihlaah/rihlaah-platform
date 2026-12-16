'use client';

import { useTranslations } from 'next-intl';

import { describePlaceTime } from '@/lib/utils/time-zone/place-time';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

interface PlaceTimeProps {
  /** Calendar day of the event, YYYY-MM-DD. */
  date: string;
  /** Clock time at the place (HH:mm or HH:mm:ss). */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data (the stored time is shown). */
  zone?: string | null;
  /** Optional deadline on the same day, in the same zone. */
  deadlineTime?: string | null;
  className?: string;
}

const DEADLINE_CLASS = 'block text-xs text-gray-600';

/**
 * A trip time on the clock of the viewer's device, without a zone label. The
 * server render and the first client render show Amsterdam time; the browser
 * zone takes over right after mount.
 */
export default function PlaceTime({ date, time, zone, deadlineTime, className }: PlaceTimeProps) {
  const deviceZone = useDeviceTimeZone();
  const translate = useTranslations('trips.timeZone');
  const view = describePlaceTime({ date, time, zone, deviceZone });
  const deadline = deadlineTime
    ? describePlaceTime({ date, time: deadlineTime, zone, deviceZone })
    : null;
  return (
    <span className={className} data-testid="place-time">
      <bdi dir="ltr" data-testid="place-time-value">
        {view.time}
      </bdi>
      {deadline ? (
        <span className={DEADLINE_CLASS} data-testid="place-time-deadline">
          {translate('deadline', { time: deadline.time })}
        </span>
      ) : null}
    </span>
  );
}
