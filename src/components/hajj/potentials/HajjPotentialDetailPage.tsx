'use client';

import { useState } from 'react';
import Link from 'next/link';
import { notFound, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { mergeFields, potentialNameOf } from '@/lib/services/hajj-potentials/potential-fields';
import { buildHajjPotentialsHref } from '@/lib/utils/hajj-dashboard-paths';
import { HajjAddedDialog } from '@/components/hajj/registration-add/HajjAddRegistration';
import { useHajjPotential } from '@/hooks/queries/useHajjPotentials';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useHajjPotentialEdits } from '@/hooks/useHajjPotentialEdits';
import { useHajjPotentialMove } from '@/hooks/useHajjPotentialMove';

import HajjPotentialComments from './HajjPotentialComments';
import HajjPotentialDelete from './HajjPotentialDelete';
import HajjPotentialDocuments from './HajjPotentialDocuments';
import HajjPotentialForm from './HajjPotentialForm';
import HajjPotentialMoveButton from './HajjPotentialMoveButton';
import HajjPotentialStatusChoice from './HajjPotentialStatusChoice';

import type { HajjPotentialDetail } from '@/lib/services/hajj-potentials/potential-types';

const HTTP_NOT_FOUND = 404;

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>;
}

interface LoadedProps {
  potential: HajjPotentialDetail;
  /** It was deleted or moved: it is not read again. */
  onGone: () => void;
}

function Heading({ potential }: { potential: HajjPotentialDetail }) {
  const translate = useTranslations('hajj.dashboard.potentials.table');
  const name = potentialNameOf(mergeFields(potential.typed, potential.corrections));
  return (
    <h1 className="min-w-0 text-2xl font-bold break-words text-gray-900">
      {name ? <bdi {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>{name}</bdi> : translate('noName')}
    </h1>
  );
}

function Loaded({ potential, onGone }: LoadedProps) {
  const translate = useTranslations('hajj.dashboard.potentials.detail');
  const router = useRouter();
  const edits = useHajjPotentialEdits(potential);
  const move = useHajjPotentialMove(potential.id, edits);
  const listHref = buildHajjPotentialsHref({ season: potential.season.slug });
  const leave = () => {
    onGone();
    router.push(listHref);
  };
  return (
    <Shell>
      <Link
        href={listHref}
        className="mb-4 inline-block text-sm font-medium text-gray-700 underline"
      >
        {translate('back')}
      </Link>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading potential={potential} />
          <HajjPotentialDelete potentialId={potential.id} onDeleted={leave} />
        </div>
        <HajjPotentialStatusChoice potential={potential} />
        <HajjPotentialForm potential={potential} edits={edits} move={move} />
        <HajjPotentialDocuments potential={potential} />
        <HajjPotentialComments potential={potential} />
        <div className="flex flex-wrap justify-end gap-3">
          <HajjPotentialMoveButton move={move} />
        </div>
      </div>
      {move.moved && <HajjAddedDialog added={move.moved} onClose={leave} />}
    </Shell>
  );
}

export default function HajjPotentialDetailPage({ potentialId }: { potentialId: string }) {
  useDashboardGuard();
  const translate = useTranslations('hajj');
  const [isGone, setGone] = useState(false);
  const { data, isPending, error } = useHajjPotential(potentialId, isGone);

  if (!isGone && error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (data) {
    return <Loaded key={data.id} potential={data} onGone={() => setGone(true)} />;
  }
  return (
    <Shell>
      {isPending ? (
        <div
          role="status"
          aria-label={translate('loading')}
          className="h-64 animate-pulse rounded-lg bg-gray-100"
        />
      ) : (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{translate('dashboard.potentials.detail.error')}</p>
        </div>
      )}
    </Shell>
  );
}
