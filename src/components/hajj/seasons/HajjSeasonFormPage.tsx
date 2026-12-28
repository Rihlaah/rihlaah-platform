'use client';

import { notFound, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import { EMPTY_SEASON_FORM_VALUES } from '@/lib/services/hajj-seasons/hajj-season-form-values';
import { HAJJ_SEASONS_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';
import HajjSeasonTabs from '@/components/hajj/packages/HajjSeasonTabs';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjSeason } from '@/hooks/queries/useHajjSeasons';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useHajjSeasonFormActions } from '@/hooks/useHajjSeasonFormActions';

import HajjPriceMailPanel from './HajjPriceMailPanel';
import HajjSeasonAddresses from './HajjSeasonAddresses';
import HajjSeasonDelete from './HajjSeasonDelete';
import HajjSeasonForm from './HajjSeasonForm';
import HajjSeasonPublishPanel from './HajjSeasonPublishPanel';
import HajjSeasonShell from './HajjSeasonShell';

import type { HajjSeasonDetail } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: create (seasonId null) and edit of one season, on one form.

const HTTP_NOT_FOUND = 404;

interface SeasonFormBodyProps {
  seasonId: string | null;
  season: HajjSeasonDetail | undefined;
}

function SeasonFormBody({ seasonId, season }: SeasonFormBodyProps) {
  const translate = useTranslations('hajj.seasonForm');
  const actions = useHajjSeasonFormActions(seasonId);
  const router = useRouter();
  return (
    <div className="flex flex-col gap-6">
      {season && (
        <>
          <HajjSeasonPublishPanel
            status={season.status}
            isBusy={actions.isChangingStatus}
            errorMessage={actions.statusError}
            onChange={actions.changeStatusOf}
          />
          <HajjPriceMailPanel season={season} />
          <HajjSeasonAddresses slug={season.slug} addresses={season.addresses} />
        </>
      )}
      <HajjSeasonForm
        initialValues={season ? season.values : EMPTY_SEASON_FORM_VALUES}
        submitLabel={season ? translate('save') : translate('create')}
        isSaving={actions.isSaving}
        serverErrors={actions.fieldErrors}
        formError={actions.formError}
        onSubmit={actions.save}
      />
      {actions.saved && (
        <p role="status" className="text-green-700">
          {translate('saved')}
        </p>
      )}
      {season && (
        <div>
          <HajjSeasonDelete season={season} onDeleted={() => router.push(HAJJ_SEASONS_PATH)} />
        </div>
      )}
    </div>
  );
}

export default function HajjSeasonFormPage({ seasonId }: { seasonId: string | null }) {
  useDashboardGuard();
  const translate = useTranslations('hajj');
  const { data: season, isPending, error } = useHajjSeason(seasonId ?? '');

  if (seasonId && error instanceof HajjSeasonApiError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  const isLoading = seasonId !== null && isPending;
  return (
    <HajjSeasonShell>
      <PageTitle
        title={
          season?.name ??
          (seasonId ? translate('seasonForm.titleSeason') : translate('seasonForm.titleNew'))
        }
      />
      <HajjSeasonTabs seasonId={seasonId} active="season" />
      {isLoading ? (
        <div
          role="status"
          aria-label={translate('loading')}
          className="h-64 animate-pulse rounded-lg bg-gray-100"
        />
      ) : (
        <SeasonFormBody seasonId={seasonId} season={season} />
      )}
    </HajjSeasonShell>
  );
}
