'use client';

import { useRouter } from 'next/navigation';

import AddMobileOrganizerForm from '@/components/organizer/mobile-organizers/AddMobileOrganizerForm';
import { useMobileOrganizerAdd } from '@/hooks/useMobileOrganizerAdd';

interface NewMobileOrganizerPanelProps {
  organizationId: string;
  listHref: string;
}

/** Card #870: "Mobiele organisator", with the form and rules of "Mijn organisatie" (card #817). */
export default function NewMobileOrganizerPanel({
  organizationId,
  listHref,
}: NewMobileOrganizerPanelProps) {
  const router = useRouter();
  const backToList = () => router.push(listHref);
  // With a notice to read (no activation mail possible) the page stays.
  const { change, notice, failure, onAdd } = useMobileOrganizerAdd(organizationId, (noPages) => {
    if (!noPages) {
      backToList();
    }
  });

  return (
    <>
      {failure && (
        <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-4">
          <div className="text-red-700">{failure}</div>
        </div>
      )}
      {notice && (
        <div role="status" className="mb-4 rounded-md border border-yellow-300 bg-yellow-50 p-4">
          {notice}
        </div>
      )}
      <AddMobileOrganizerForm saving={change.isPending} onCancel={backToList} onSubmit={onAdd} />
    </>
  );
}
