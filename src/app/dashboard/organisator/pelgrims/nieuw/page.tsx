'use client';

import { useTranslations } from 'next-intl';

import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import NewPilgrimForm from '@/components/organizer/staff/NewPilgrimForm';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

const PILGRIM_LIST_HREF = '/dashboard/organisator/pelgrims';

export default function NieuwePelgrimPage() {
  const translate = useTranslations('pilgrims.new');
  const { data: user, isPending: loading } = useCurrentUser();

  useDashboardGuard();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="pelgrims" />
        <PageContainer>
          <div className="flex h-64 items-center justify-center">
            <div className="text-lg text-gray-600">{translate('loading')}</div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="pelgrims" />

      <PageContainer>
        <div className="mb-8">
          <PageTitle title={translate('title')} subtitle={translate('subtitle')} />
        </div>

        <OwnAppSignInNotice organizationId={user?.organization_id} />

        <NewPilgrimForm listHref={PILGRIM_LIST_HREF} />
      </PageContainer>
    </div>
  );
}
