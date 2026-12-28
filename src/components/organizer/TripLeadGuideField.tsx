'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { guideService } from '@/lib/database';

import type { Guide } from '@/lib/types';

export interface LeadGuideChange {
  lead_guide_id: string | null;
  guides_info: string | null;
}

interface TripLeadGuideFieldProps {
  organizationId: string;
  leadGuideId: string | null | undefined;
  disabled?: boolean;
  onChange: (change: LeadGuideChange) => void;
}

function useOrganizationGuides(organizationId: string): Guide[] {
  const [guides, setGuides] = useState<Guide[]>([]);
  useEffect(() => {
    let active = true;
    guideService
      .getByOrganizationId(organizationId)
      .then((loaded) => active && setGuides(loaded))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [organizationId]);
  return guides;
}

/** The trip's guide and its display name, or nulls for "Geen begeleider". */
export function toLeadGuideChange(guides: Guide[], guideId: string): LeadGuideChange {
  const guide = guides.find((candidate) => candidate.id === guideId);
  if (!guide) {
    return { lead_guide_id: null, guides_info: null };
  }
  return { lead_guide_id: guide.id, guides_info: `${guide.first_name} ${guide.last_name}` };
}

/** Card #604: pick (or add later) the trip's guide while editing "Reisgegevens". */
export default function TripLeadGuideField({
  organizationId,
  leadGuideId,
  disabled = false,
  onChange,
}: TripLeadGuideFieldProps) {
  const translate = useTranslations('trips.leadGuide');
  const guides = useOrganizationGuides(organizationId);
  return (
    <>
      <label htmlFor="trip-lead-guide" className="mb-1 block text-sm font-medium text-gray-700">
        {translate('label')}{' '}
        <span className="font-normal text-gray-500">{translate('optional')}</span>
      </label>
      <select
        id="trip-lead-guide"
        aria-describedby="trip-lead-guide-help"
        value={leadGuideId ?? ''}
        disabled={disabled}
        onChange={(event) => onChange(toLeadGuideChange(guides, event.target.value))}
        className="h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-lg text-gray-900 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500"
      >
        <option value="">{translate('none')}</option>
        {guides.map((guide) => (
          <option key={guide.id} value={guide.id} data-ph-mask>
            {guide.first_name} {guide.last_name}
          </option>
        ))}
      </select>
      <p id="trip-lead-guide-help" className="mt-1 text-sm text-gray-500">
        {translate('help')}
      </p>
    </>
  );
}
