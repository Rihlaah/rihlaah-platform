'use client';

import { useTranslations } from 'next-intl';

import { useActiveOrganizerCount } from '@/hooks/queries/useOrganizations';
import { usePlanLimitsViaApi } from '@/hooks/queries/useSubscriptions';

const UNLIMITED = -1;

/** "Actieve organisatoren: 2/3", the room the plan leaves for another organizer. */
export default function ActiveOrganizerCount({ organizationId }: { organizationId: string }) {
  const translate = useTranslations('organization.page.organizers');
  const { data: current } = useActiveOrganizerCount(organizationId);
  const { data: limits } = usePlanLimitsViaApi(organizationId);
  if (current === undefined || !limits) {
    return null;
  }
  const max = limits.maxOrganizers;
  const text =
    max === UNLIMITED
      ? translate('activeCountUnlimited', { current })
      : translate('activeCount', { current, max: max ?? 0 });
  return <p className="mb-4 text-sm text-gray-600">{text}</p>;
}
