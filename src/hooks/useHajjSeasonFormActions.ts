'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import { hajjSeasonEditPath } from '@/lib/services/hajj-seasons/hajj-season-paths';
import {
  useChangeHajjSeasonStatus,
  useCreateHajjSeason,
  useUpdateHajjSeason,
} from '@/hooks/queries/useHajjSeasons';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { HajjSeasonStatusAction } from '@/hooks/queries/useHajjSeasons';
import type { HajjSeasonFormValues } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: what saving and publishing do on the season page, and what they show afterwards.

const GENERIC_ERROR = 'Er is iets misgegaan. Probeer het later opnieuw.';

function fieldErrorsOf(failure: unknown): HajjFieldErrors {
  return failure instanceof HajjSeasonApiError ? failure.fields : {};
}

function messageOf(error: unknown): string {
  return error instanceof HajjSeasonApiError ? error.message : GENERIC_ERROR;
}

export function useHajjSeasonFormActions(seasonId: string | null) {
  const router = useRouter();
  const create = useCreateHajjSeason();
  const update = useUpdateHajjSeason(seasonId ?? '');
  const changeStatus = useChangeHajjSeasonStatus(seasonId ?? '');
  const [fieldErrors, setFieldErrors] = useState<HajjFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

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
      const fields = fieldErrorsOf(failure);
      setFieldErrors(fields);
      // A message that already shows at its field is not repeated at the top of the form.
      setFormError(Object.keys(fields).length > 0 ? null : messageOf(failure));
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

  return {
    save,
    changeStatusOf,
    fieldErrors,
    formError,
    statusError,
    saved,
    isSaving: create.isPending || update.isPending,
    isChangingStatus: changeStatus.isPending,
  };
}
