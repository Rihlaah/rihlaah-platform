'use client';

import { useTranslations } from 'next-intl';

import { buildTripCreatedByText } from '@/lib/utils/trip-created-by';
import { useOrganization } from '@/hooks/queries/useOrganizations';

interface TripCreatedByLabelProps {
  createdOnBehalfByAdmin: boolean | null | undefined;
  organizationId: string;
}

/** "Aangemaakt door Rihlaah-beheer namens {organisatie}" for trips made via act-as (card #511). */
export default function TripCreatedByLabel({
  createdOnBehalfByAdmin,
  organizationId,
}: TripCreatedByLabelProps) {
  const { data: organization } = useOrganization(createdOnBehalfByAdmin ? organizationId : null);
  const translate = useTranslations('trips.createdBy');
  const text = buildTripCreatedByText(
    createdOnBehalfByAdmin,
    organization?.company_name,
    translate,
  );
  if (!text) {
    return null;
  }
  return <p className="mb-4 text-base text-gray-600">{text}</p>;
}
