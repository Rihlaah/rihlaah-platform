'use client';

import { useTranslations } from 'next-intl';

import ResendActivationButton from '@/components/organizer/ResendActivationButton';
import { useOrganizersAwaitingActivation } from '@/hooks/queries/useOrganizersAwaitingActivation';

import type { Organizer } from '@/lib/types';

/** Only for an organizer whose account still waits for activation: send the mail again. */
export default function OrganizerActivation({ organizer }: { organizer?: Organizer | null }) {
  const translate = useTranslations('organizerUsers.edit.fields');
  const { data: awaitingIds = [] } = useOrganizersAwaitingActivation(
    organizer?.organization_id ?? null,
  );
  if (!organizer || !awaitingIds.includes(organizer.id)) {
    return null;
  }
  return (
    <div className="mt-6">
      <p className="mb-2 text-sm font-medium text-gray-700">{translate('activation')}</p>
      <ResendActivationButton email={organizer.email} firstName={organizer.first_name} />
    </div>
  );
}
