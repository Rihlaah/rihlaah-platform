'use client';

import Link from 'next/link';
import { notFound } from 'next/navigation';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { buildHajjListHref } from '@/lib/utils/hajj-dashboard-paths';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjRegistration } from '@/hooks/queries/useHajjDashboard';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import HajjDocumentsBlock from './HajjDocumentsBlock';
import HajjRegistrationFacts from './HajjRegistrationFacts';

const HTTP_NOT_FOUND = 404;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="hadj" />
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>
    </div>
  );
}

interface HajjRegistrationDetailPageProps {
  registrationId: string;
}

export default function HajjRegistrationDetailPage({
  registrationId,
}: HajjRegistrationDetailPageProps) {
  useDashboardGuard();
  const { data, isPending, error } = useHajjRegistration(registrationId);

  if (error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (isPending) {
    return (
      <Shell>
        <div
          role="status"
          aria-label="Laden"
          className="h-64 animate-pulse rounded-lg bg-gray-100"
        />
      </Shell>
    );
  }
  if (!data) {
    return (
      <Shell>
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">
            Er is een fout opgetreden bij het ophalen van de aanmelding.
          </p>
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
        Terug naar aanmeldingen
      </Link>
      <PageTitle title={data.registrationNumber} subtitle={data.season.name} />
      <div className="flex flex-col gap-6">
        <HajjRegistrationFacts registration={data} />
        <HajjDocumentsBlock
          registrationId={data.id}
          hasPhoto={data.mainBooker?.hasPhoto ?? false}
          hasPassportCopy={data.mainBooker?.hasPassportCopy ?? false}
        />
      </div>
    </Shell>
  );
}
