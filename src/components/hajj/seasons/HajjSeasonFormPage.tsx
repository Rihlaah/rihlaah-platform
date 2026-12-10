'use client';

import { useState } from 'react';
import { notFound, useRouter } from 'next/navigation';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import { EMPTY_SEASON_FORM_VALUES } from '@/lib/services/hajj-seasons/hajj-season-form-values';
import { hajjSeasonEditPath } from '@/lib/services/hajj-seasons/hajj-season-paths';
import PageTitle from '@/components/layout/PageTitle';
import {
  useChangeHajjSeasonStatus,
  useCreateHajjSeason,
  useHajjSeason,
  useUpdateHajjSeason,
} from '@/hooks/queries/useHajjSeasons';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import HajjSeasonAddresses from './HajjSeasonAddresses';
import HajjSeasonForm from './HajjSeasonForm';
import HajjSeasonPublishPanel from './HajjSeasonPublishPanel';
import HajjSeasonShell from './HajjSeasonShell';

import type { HajjFieldErrors } from './HajjFormField';
import type { HajjSeasonStatusAction } from '@/hooks/queries/useHajjSeasons';
import type { HajjSeasonFormValues } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: create (seasonId null) and edit of one season, on one form.

const HTTP_NOT_FOUND = 404;
const GENERIC_ERROR = 'Er is iets misgegaan. Probeer het later opnieuw.';

function messageOf(error: unknown): string {
  return error instanceof HajjSeasonApiError ? error.message : GENERIC_ERROR;
}

export default function HajjSeasonFormPage({ seasonId }: { seasonId: string | null }) {
  useDashboardGuard();
  const router = useRouter();
  const { data: season, isPending, error } = useHajjSeason(seasonId ?? '');
  const create = useCreateHajjSeason();
  const update = useUpdateHajjSeason(seasonId ?? '');
  const changeStatus = useChangeHajjSeasonStatus(seasonId ?? '');
  const [fieldErrors, setFieldErrors] = useState<HajjFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (seasonId && error instanceof HajjSeasonApiError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (seasonId && isPending) {
    return (
      <HajjSeasonShell>
        <div
          role="status"
          aria-label="Laden"
          className="h-64 animate-pulse rounded-lg bg-gray-100"
        />
      </HajjSeasonShell>
    );
  }

  async function save(values: HajjSeasonFormValues) {
    setFieldErrors({});
    setFormError(null);
    setSaved(false);
    try {
      const result = await (seasonId ? update : create).mutateAsync(values);
      if (seasonId) {
        setSaved(true);
      } else {
        router.push(hajjSeasonEditPath(result.id));
      }
    } catch (failure: unknown) {
      setFieldErrors(failure instanceof HajjSeasonApiError ? failure.fields : {});
      setFormError(messageOf(failure));
    }
  }

  async function changeStatusOf(action: HajjSeasonStatusAction) {
    setStatusError(null);
    try {
      await changeStatus.mutateAsync(action);
    } catch (failure: unknown) {
      setStatusError(messageOf(failure));
    }
  }

  return (
    <HajjSeasonShell>
      <PageTitle title={season ? season.name : 'Nieuw seizoen'} />
      <div className="flex flex-col gap-6">
        {season && (
          <>
            <HajjSeasonPublishPanel
              status={season.status}
              isBusy={changeStatus.isPending}
              errorMessage={statusError}
              onChange={changeStatusOf}
            />
            <HajjSeasonAddresses slug={season.slug} addresses={season.addresses} />
          </>
        )}
        <HajjSeasonForm
          initialValues={season ? season.values : EMPTY_SEASON_FORM_VALUES}
          submitLabel={season ? 'Opslaan' : 'Seizoen aanmaken'}
          isSaving={create.isPending || update.isPending}
          serverErrors={fieldErrors}
          formError={formError}
          onSubmit={save}
        />
        {saved && (
          <p role="status" className="text-green-700">
            Opgeslagen.
          </p>
        )}
      </div>
    </HajjSeasonShell>
  );
}
