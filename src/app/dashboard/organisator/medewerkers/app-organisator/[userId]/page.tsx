'use client';

import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { STAFF_LIST_PATH } from '@/lib/routing/staff-pages';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import MobileOrganizerDetails from '@/components/organizer/mobile-organizers/MobileOrganizerDetails';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useMobileOrganizers } from '@/hooks/queries/useMobileOrganizers';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useMobileOrganizerActions } from '@/hooks/useMobileOrganizerActions';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

interface ActionsProps {
  person: MobileOrganizer;
  actions: ReturnType<typeof useMobileOrganizerActions>;
}

function Actions({ person, actions }: ActionsProps) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  return (
    <div className="mt-8 flex flex-wrap justify-between gap-4">
      <button
        type="button"
        disabled={actions.busy}
        onClick={() => actions.onRemove(person)}
        className="rounded-lg bg-red-600 px-6 py-2 text-white transition-colors hover:bg-red-700 disabled:opacity-50"
      >
        {translate('remove')}
      </button>
      <button
        type="button"
        disabled={actions.busy}
        onClick={() => actions.onToggleStatus(person)}
        className="rounded-lg border border-gray-300 px-6 py-2 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        {person.status === 'active' ? translate('block') : translate('unblock')}
      </button>
    </div>
  );
}

function Person({ organizationId, userId }: { organizationId: string; userId: string }) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const router = useRouter();
  const { data: organizers, isError } = useMobileOrganizers(organizationId);
  const actions = useMobileOrganizerActions(organizationId, () => router.push(STAFF_LIST_PATH));
  const person = organizers?.find((candidate) => candidate.id === userId);

  if (isError) {
    return <p role="alert">{translate('loadFailed')}</p>;
  }
  if (!person) {
    // A removed person leaves the list before the page is left.
    const isGone = Boolean(organizers) && !actions.busy && !actions.removed;
    return isGone ? <p>{translate('errors.notFound')}</p> : null;
  }
  return (
    <>
      {actions.failure && (
        <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-4">
          <p className="text-red-700">{actions.failure}</p>
        </div>
      )}
      <MobileOrganizerDetails person={person} organizationId={organizationId} />
      <Actions person={person} actions={actions} />
    </>
  );
}

/** Card #869: the page of one "Organisator (app)". */
export default function AppOrganizerPage() {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const router = useRouter();
  const { userId } = useParams<{ userId: string }>();
  const { data: user } = useCurrentUser();

  useDashboardGuard();

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="medewerkers" />
      <PageContainer className="max-w-4xl">
        <button
          type="button"
          onClick={() => router.push(STAFF_LIST_PATH)}
          className="mb-4 text-yellow-700 underline hover:text-yellow-800"
        >
          {translate('back')}
        </button>
        <PageTitle title={translate('title')} className="mb-8" />
        <div className="rounded-lg bg-white p-8 shadow">
          {user?.organization_id && (
            <Person organizationId={user.organization_id} userId={userId} />
          )}
        </div>
      </PageContainer>
    </div>
  );
}
