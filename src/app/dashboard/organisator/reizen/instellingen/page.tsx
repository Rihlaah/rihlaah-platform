'use client';

import { useTranslations } from 'next-intl';

import LoadErrorPanel from '@/components/dashboard/LoadErrorPanel';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import TripDefaultsForm from './TripDefaultsForm';
import { useTripDefaults } from './use-trip-defaults';

function TripDefaults({ organizationId }: { organizationId: string }) {
  const translate = useTranslations('trips.settings');
  const translateCommon = useTranslations('common');
  const { query, row, draft, change, save, saving, saveState } = useTripDefaults(organizationId);

  if (row && draft) {
    return (
      <TripDefaultsForm
        row={row}
        draft={draft}
        saving={saving}
        saveState={saveState}
        onChange={change}
        onSave={save}
      />
    );
  }
  if (query.error) {
    return <LoadErrorPanel message={translate('loadError')} onRetry={() => void query.refetch()} />;
  }
  return <p className="py-8 text-center text-gray-600">{translateCommon('status.loading')}</p>;
}

/** Card #853: the defaults for the organization's new trips. */
export default function TripDefaultSettingsPage() {
  const translate = useTranslations('trips.settings');
  const { data: user, error, refetch } = useCurrentUser();

  useDashboardGuard();

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="reizen" />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <PageTitle title={translate('title')} subtitle={translate('defaults.subtitle')} />
        {error ? (
          <LoadErrorPanel message={translate('loadError')} onRetry={() => void refetch()} />
        ) : (
          <TripDefaults organizationId={user?.organization_id ?? ''} />
        )}
      </main>
    </div>
  );
}
