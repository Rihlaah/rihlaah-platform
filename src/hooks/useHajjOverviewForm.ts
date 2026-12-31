'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { toOverviewBody } from '@/lib/services/hajj-overview-editor/overview-form-values';
import { fieldsByPath } from '@/lib/utils/field-errors';
import { createHajjPackageOverviewSchema } from '@/lib/validations/hajj-package-overview.schema';
import { useSaveHajjPackageOverview } from '@/hooks/queries/useHajjPackageOverview';
import { fieldErrorsOf, useFailureMessage } from '@/hooks/useHajjPackageActions';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type { OverviewFormValues } from '@/lib/services/hajj-overview-editor/overview-form-values';
import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';
import type { FormEvent } from 'react';

// The overview form of one package: checked with the schema of the API first, so a mistake shows
// next to its field without a round trip; the server answers the rest.

export interface OverviewFormOptions {
  seasonId: string;
  packageId: string;
  /** The room types ticked on the package: only these have a price. */
  roomTypes: HajjRoomType[];
  initialValues: OverviewFormValues;
  onSaved: () => void;
}

function useOverviewProblems() {
  const [errors, setErrors] = useState<HajjFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  function show(fields: HajjFieldErrors, message: string | null) {
    setErrors(fields);
    setFormError(message);
  }
  return { errors, formError, show };
}

export function useHajjOverviewForm(options: OverviewFormOptions) {
  const translate = useTranslations('hajjSeasons.packages');
  const validation = useTranslations('hajjSeasons.packages.overview.validation');
  const save = useSaveHajjPackageOverview(options.seasonId, options.packageId);
  const messageOf = useFailureMessage();
  const problems = useOverviewProblems();
  const [values, setValues] = useState(options.initialValues);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = toOverviewBody(values, options.roomTypes);
    const checked = createHajjPackageOverviewSchema(validation).safeParse(body);
    if (!checked.success) {
      problems.show(fieldsByPath(checked.error), translate('api.checkFields'));
      return;
    }
    problems.show({}, null);
    try {
      await save.mutateAsync(body);
      options.onSaved();
    } catch (failure: unknown) {
      problems.show(fieldErrorsOf(failure), messageOf(failure));
    }
  }

  return {
    values,
    change: (patch: Partial<OverviewFormValues>) => setValues({ ...values, ...patch }),
    errors: problems.errors,
    formError: problems.formError,
    isSaving: save.isPending,
    submit,
  };
}
