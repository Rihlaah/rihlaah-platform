'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { hajjApiBasePath } from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjRegistrationFormConfig,
  registrationRulesOf,
} from '@/lib/services/hajj-registration-form/registration-form-config';
import {
  clampCompanionCount,
  type EditableField,
  type HajjRegistrationForm,
  withField,
  withoutDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import {
  type FieldErrors,
  validateRegistrationForm,
} from '@/lib/services/hajj-registration-form/registration-form-validation';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';

import { useHajjDocumentUpload } from './useHajjDocumentUpload';
import { type HajjRegistrationFormState } from './useHajjRegistrationForm';
import { useHajjRegistrationSubmit } from './useHajjRegistrationSubmit';

// Card #683: the controller of the short registration form in guide step 1: field updates, the
// check before sending, the photo uploads and the submit.

type SetErrors = (change: (current: FieldErrors) => FieldErrors) => void;

/** Reports the start of a registration once, at the first thing the visitor fills in. */
function useRegistrationStartEvent(config: HajjRegistrationFormConfig) {
  const hasStarted = useRef(false);
  return useCallback(() => {
    if (hasStarted.current || config.isPreview) {
      return;
    }
    hasStarted.current = true;
    trackGaEvent('hajj_registration_start', { season: config.seasonSlug });
  }, [config.isPreview, config.seasonSlug]);
}

function useFieldSetter(
  config: HajjRegistrationFormConfig,
  update: HajjRegistrationFormState['update'],
  setErrors: SetErrors,
) {
  const reportStart = useRegistrationStartEvent(config);
  return useCallback(
    <Field extends EditableField>(field: Field, value: HajjRegistrationForm[Field]) => {
      reportStart();
      update((current) => withField(current, field, value));
      setErrors((current) => {
        const { [field]: _removed, ...rest } = current;
        return rest;
      });
    },
    [reportStart, setErrors, update],
  );
}

function useSubmitTarget(
  config: HajjRegistrationFormConfig,
  state: HajjRegistrationFormState,
  onRegistered: (registrationNumber: string) => void,
) {
  const { discard, update } = state;
  return useMemo(
    () => ({
      apiBase: hajjApiBasePath(config.orgSlug, config.seasonSlug),
      seasonSlug: config.seasonSlug,
      onSuccess: (registrationNumber: string) => {
        discard();
        onRegistered(registrationNumber);
      },
      onPhotosExpired: () => update(withoutDocuments),
    }),
    [config.orgSlug, config.seasonSlug, discard, onRegistered, update],
  );
}

export function useHajjRegistration(
  config: HajjRegistrationFormConfig,
  state: HajjRegistrationFormState,
  onRegistered: (registrationNumber: string) => void,
) {
  const { form, update } = state;
  const [errors, setErrorState] = useState<FieldErrors>({});
  // Counts the sends that ended in field errors: each one moves the focus to the summary again.
  const [failedAttempts, setFailedAttempts] = useState(0);
  const setErrors: SetErrors = useCallback((change) => setErrorState(change), []);
  const setField = useFieldSetter(config, update, setErrors);
  const uploads = useHajjDocumentUpload({
    apiBase: hajjApiBasePath(config.orgSlug, config.seasonSlug),
    form,
    update,
  });
  const submission = useHajjRegistrationSubmit(useSubmitTarget(config, state, onRegistered));

  const showErrors = useCallback((found: FieldErrors) => {
    setErrorState(found);
    setFailedAttempts((count) => count + 1);
  }, []);

  const submit = useCallback(
    async (honeypot: string) => {
      const found = validateRegistrationForm(form, registrationRulesOf(config));
      if (Object.keys(found).length) {
        showErrors(found);
        return;
      }
      const failure = await submission.submit(form, honeypot);
      if (failure?.kind === 'invalid') {
        showErrors(failure.fields);
      }
    },
    [config, form, showErrors, submission],
  );

  const setCompanionCount = useCallback(
    (count: number) =>
      setField('companion_count', clampCompanionCount(count, maxCompanionsOf(config))),
    [config, setField],
  );

  return { form, errors, failedAttempts, setField, setCompanionCount, submit, submission, uploads };
}

export type HajjRegistrationController = ReturnType<typeof useHajjRegistration>;
