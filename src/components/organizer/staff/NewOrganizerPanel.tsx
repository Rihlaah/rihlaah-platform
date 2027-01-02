'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import ActiveOrganizerCount from '@/components/organizer/organizers/ActiveOrganizerCount';
import AddOrganizerForm from '@/components/organizer/organizers/AddOrganizerForm';
import { useCanAddOrganizer } from '@/hooks/queries/useOrganizations';
import { useAddOrganizer } from '@/hooks/useAddOrganizer';

interface NewOrganizerPanelProps {
  organizationId: string;
  listHref: string;
}

/** Card #870: "Organisator" on "Nieuwe medewerker", with the count and limit of the plan. */
export default function NewOrganizerPanel({ organizationId, listHref }: NewOrganizerPanelProps) {
  const router = useRouter();
  const translate = useTranslations('organization.page.errors');
  const [failure, setFailure] = useState<string | null>(null);
  const { data: canAdd } = useCanAddOrganizer(organizationId);
  const backToList = () => router.push(listHref);
  const addOrganizer = useAddOrganizer({
    organizationId,
    onFailure: setFailure,
    onAdded: backToList,
  });
  const refusal = canAdd && !canAdd.canAdd ? (canAdd.reason ?? translate('limitReached')) : null;

  return (
    <>
      <ActiveOrganizerCount organizationId={organizationId} />
      {(failure ?? refusal) && (
        <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-4">
          <div className="text-red-700">{failure ?? refusal}</div>
        </div>
      )}
      {!refusal && (
        <AddOrganizerForm
          newOrganizerData={addOrganizer.data}
          addingOrganizer={addOrganizer.adding}
          onInputChange={addOrganizer.onInputChange}
          onCancel={backToList}
          onSubmit={() => {
            setFailure(null);
            void addOrganizer.submit();
          }}
        />
      )}
    </>
  );
}
