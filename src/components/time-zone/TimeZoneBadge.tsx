'use client';

import { useTranslations } from 'next-intl';

interface TimeZoneBadgeProps {
  /** Text of the badge: "GMT+3" or "GMT+3 · lokale tijd". */
  label: string;
  className?: string;
}

const BADGE_CLASS =
  'inline-flex items-center rounded bg-gray-100 px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-gray-800';

export default function TimeZoneBadge({ label, className }: TimeZoneBadgeProps) {
  const translate = useTranslations('trips.timeZone');
  return (
    <span
      role="note"
      aria-label={translate('accessibleName', { badge: label })}
      dir="ltr"
      data-testid="time-zone-badge"
      className={className ? `${BADGE_CLASS} ${className}` : BADGE_CLASS}
    >
      {label}
    </span>
  );
}
