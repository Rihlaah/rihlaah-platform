'use client';

import { DEFAULT_ORGANIZATION_TIME_ZONE } from '@/lib/utils/date-time';
import { formatMoment } from '@/lib/utils/time-zone/moment-format';
import { useDeviceTimeZone } from '@/hooks/useDeviceTimeZone';

import TimeZoneBadge from './TimeZoneBadge';

import type { MomentFormat } from '@/lib/utils/time-zone/moment-format';

interface LocalDateTimeProps {
  /** A timestamp (ISO string or Date). A date-only value is shown as that same day. */
  value: string | Date | null | undefined;
  /**
   * `dateTime` (dd-mm-yyyy HH:mm + badge), `date` (the viewer's calendar day)
   * or `time` (HH:mm + badge, for a table with separate date and time columns).
   */
  format?: MomentFormat;
  /** Text for an empty or invalid value. */
  fallback?: string;
  className?: string;
}

/**
 * A moment (booking created, paid, last login, ...) in the viewer's browser
 * zone with a GMT badge. The server render and the first client render show
 * Amsterdam time (with its own badge), so hydration never mismatches; the
 * browser zone takes over right after mount.
 */
export default function LocalDateTime({
  value,
  format = 'dateTime',
  fallback = '',
  className,
}: LocalDateTimeProps) {
  const deviceZone = useDeviceTimeZone();
  const view = formatMoment(value, deviceZone ?? DEFAULT_ORGANIZATION_TIME_ZONE, format);
  if (!view) {
    return fallback ? <>{fallback}</> : null;
  }
  return (
    <span className={className} data-testid="local-date-time">
      {view.text}
      {view.badge ? (
        <>
          {' '}
          <TimeZoneBadge label={view.badge} />
        </>
      ) : null}
    </span>
  );
}
