'use client';

import OrganizerHeader from '@/components/layout/OrganizerHeader';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import { TripWizard } from './TripWizard';

function WizardSkeleton() {
  return (
    <div className="animate-pulse" data-testid="wizard-loading">
      <div className="mb-8 h-9 w-1/3 rounded bg-gray-200" />
      <div className="h-64 rounded-xl border border-gray-200 bg-white" />
    </div>
  );
}

export default function NieuweReisPage() {
  useDashboardGuard();
  const { data: user } = useCurrentUser();
  const organizationId = user?.organization_id;
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />
      <main className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6">
        {user && organizationId ? (
          <TripWizard key={organizationId} owner={{ userId: user.id, organizationId }} />
        ) : (
          <WizardSkeleton />
        )}
      </main>
    </div>
  );
}
