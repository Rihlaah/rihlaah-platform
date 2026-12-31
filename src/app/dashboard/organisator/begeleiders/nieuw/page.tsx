'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import NewGuideForm from '@/components/organizer/staff/NewGuideForm';
import NewPilgrimForm from '@/components/organizer/staff/NewPilgrimForm';
import StaffRoleField from '@/components/organizer/staff/StaffRoleField';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { StaffRole } from '@/lib/types/staff';

const STAFF_LIST_HREF = '/dashboard/organisator/begeleiders';

/** Card #869: "Nieuwe medewerker". The role decides which form is shown. */
export default function NieuweMedewerkerPage() {
  const translate = useTranslations('trips.guides.new');
  const commonStatus = useTranslations('common.status');
  const { data: user, isPending: loading } = useCurrentUser();
  const [role, setRole] = useState<StaffRole | null>(null);

  useDashboardGuard();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="begeleiders" />
        <PageContainer>
          <div className="flex h-64 items-center justify-center">
            <div className="text-lg text-gray-600">{commonStatus('loading')}</div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="begeleiders" />

      <PageContainer>
        <div className="mb-8">
          <PageTitle title={translate('title')} subtitle={translate('subtitle')} />
        </div>

        <OwnAppSignInNotice organizationId={user?.organization_id} />

        <StaffRoleField value={role} onChange={setRole} />

        {role === 'guide' && <NewGuideForm listHref={STAFF_LIST_HREF} />}
        {role === 'pilgrim' && <NewPilgrimForm isStaff listHref={STAFF_LIST_HREF} />}
      </PageContainer>
    </div>
  );
}
