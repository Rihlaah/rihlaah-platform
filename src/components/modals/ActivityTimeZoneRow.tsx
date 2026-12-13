'use client';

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

function deadlineZoneNote(zone: string, date: string): string {
  const noon = dateOnlyToNoonUtc(date);
  return noon ? `Dezelfde tijdzone als de starttijd (${gmtLabel(zone, noon)}).` : '';
}

/** Tijdzone select of the activity form; the deadline uses the same zone. */
export default function ActivityTimeZoneRow({
  zone,
  onChange,
  date,
  stay,
}: ActivityTimeZoneRowProps) {
  return (
    <div className="grid grid-cols-2 items-start gap-6">
      <TimeZoneSelect
        value={zone}
        onChange={onChange}
        date={date}
        stay={stay}
        id="activity-time-zone"
      />
      <p className="pt-9 text-sm text-gray-600" data-testid="activity-deadline-zone-note">
        {deadlineZoneNote(zone, date)}
      </p>
    </div>
  );
}
