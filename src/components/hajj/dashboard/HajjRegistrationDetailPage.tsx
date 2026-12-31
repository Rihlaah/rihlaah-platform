'use client';

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { buildHajjListHref } from '@/lib/utils/hajj-dashboard-paths';
import HajjPotentialCommentsBlock from '@/components/hajj/potentials/HajjPotentialCommentsBlock';
import HajjRegistrationEditor from '@/components/hajj/registration-edit/HajjRegistrationEditor';
import HajjStatusPanel from '@/components/hajj/registration-status/HajjStatusPanel';
import { useHajjRegistration } from '@/hooks/queries/useHajjDashboard';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import HajjDocumentsBlock from './HajjDocumentsBlock';
import HajjRegistrationFacts from './HajjRegistrationFacts';

const HTTP_NOT_FOUND = 404;

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>;
}

interface HajjRegistrationDetailPageProps {
  registrationId: string;
}

export default function HajjRegistrationDetailPage({
  registrationId,
}: HajjRegistrationDetailPageProps) {
  useDashboardGuard();
  const translate = useTranslations('hajj');
  const { data, isPending, error } = useHajjRegistration(registrationId);

  if (error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (isPending) {
    return (
      <Shell>
        <div
          role="status"
          aria-label={translate('loading')}
          className="h-64 animate-pulse rounded-lg bg-gray-100"
        />
      </Shell>
    );
  }
  if (!data) {
    return (
      <Shell>
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{translate('dashboard.detail.error')}</p>
        </div>
      </Shell>
    );
  }
  return (
    <Shell>
      <Link
        href={buildHajjListHref({ season: data.season.slug })}
        className="mb-4 inline-block text-sm font-medium text-gray-700 underline"
      >
        {translate('dashboard.detail.back')}
      </Link>
      <div className="flex flex-col gap-6">
        <HajjStatusPanel registration={data} />
        <HajjRegistrationFacts registration={data} />
        <HajjRegistrationEditor key={data.id} registration={data} />
        <HajjDocumentsBlock registration={data} />
        <HajjPotentialCommentsBlock comments={data.potentialComments} />
      </div>
    </Shell>
  );
}
