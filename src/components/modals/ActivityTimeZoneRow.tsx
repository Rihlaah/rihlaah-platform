'use client';

import { useTranslations } from 'next-intl';

import { dateOnlyToNoonUtc } from '@/lib/utils/time-zone/date-only';
import { gmtLabel } from '@/lib/utils/time-zone/gmt-label';
import TimeZoneSelect from '@/components/time-zone/TimeZoneSelect';

import type { StayZone } from '@/lib/utils/time-zone/stay-zone';

interface ActivityTimeZoneRowProps {
  zone: string;
  onChange: (zone: string) => void;
  /** Date of the activity (YYYY-MM-DD). */
  date: string;
  stay: StayZone | null;
}

interface ActivityDeadlineZoneNoteProps {
  zone: string;
  /** Date of the activity (YYYY-MM-DD). */
  date: string;
}

/** Tijdzone select of the activity form. */
export default function ActivityTimeZoneRow({
  zone,
  onChange,
  date,
  stay,
}: ActivityTimeZoneRowProps) {
  return (
    <TimeZoneSelect
      value={zone}
      onChange={onChange}
      date={date}
      stay={stay}
      id="activity-time-zone"
    />
  );
}

/** Says which zone the deadline is in: always the zone of the start time. */
export function ActivityDeadlineZoneNote({ zone, date }: ActivityDeadlineZoneNoteProps) {
  const translate = useTranslations('trips.activity');
  const noon = dateOnlyToNoonUtc(date);
  return (
    <p className="text-sm text-gray-600" data-testid="activity-deadline-zone-note">
      {noon ? translate('deadlineZoneNote', { gmt: gmtLabel(zone, noon) }) : ''}
    </p>
  );
}
