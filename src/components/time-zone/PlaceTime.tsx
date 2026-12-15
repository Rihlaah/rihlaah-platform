'use client';

import { useTranslations } from 'next-intl';

import { describePlaceTime } from '@/lib/utils/time-zone/place-time';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

import TimeZoneBadge from './TimeZoneBadge';

interface PlaceTimeProps {
  /** Calendar day of the event, YYYY-MM-DD. */
  date: string;
  /** Clock time at the place (HH:mm or HH:mm:ss). */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data (no badge, as before). */
  zone?: string | null;
  /** Optional deadline on the same day, in the same zone. */
  deadlineTime?: string | null;
  className?: string;
}

const LOCAL_LINE_CLASS = 'block text-xs text-gray-600';

/**
 * A trip time with the clock time of the place where it happens, a GMT badge
 * and, when the viewer is in another offset, a muted line with the viewer's
 * own time (contract 2.3).
 */
export default function PlaceTime({ date, time, zone, deadlineTime, className }: PlaceTimeProps) {
  const deviceZone = useDeviceTimeZone();
  const translate = useTranslations('trips.timeZone');
  const locale = useAppLocale();
  const view = describePlaceTime({ date, time, zone, deviceZone, translate, locale });
  const deadline = deadlineTime
    ? describePlaceTime({ date, time: deadlineTime, zone, deviceZone, translate, locale })
    : null;
  return (
    <span className={className} data-testid="place-time">
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <bdi dir="ltr" data-testid="place-time-value">
          {view.time}
        </bdi>
        {view.badge ? <TimeZoneBadge label={view.badge} /> : null}
      </span>
      {view.localLine ? (
        <span className={LOCAL_LINE_CLASS} data-testid="place-time-local">
          {view.localLine}
        </span>
      ) : null}
      {deadline ? (
        <span className={LOCAL_LINE_CLASS} data-testid="place-time-deadline">
          {formatDeadlineText(translate, deadline.time, deadline.localTime)}
        </span>
      ) : null}
    </span>
  );
}

// "Deadline 13:00", plus "(= 11:00 lokale tijd)" when the viewer's offset differs.
function formatDeadlineText(
  translate: ReturnType<typeof useTranslations>,
  time: string,
  localTime: string | null,
): string {
  return localTime
    ? translate('deadlineLocal', { time, localTime })
    : translate('deadline', { time });
}
