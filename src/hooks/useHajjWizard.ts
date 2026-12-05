'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { trackGaEvent } from '@/lib/analytics/ga';
import { hajjApiBasePath } from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjRegistrationForm,
  type HajjWizardStep,
  type PartyCounts,
  prefillMainApplicant,
  withCounts,
  withFieldValue,
  withoutDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import {
  type FieldErrors,
  locateFirstError,
  validateMainApplicantStep,
  validatePartyStep,
  validatePersonStep,
  validateWholeForm,
} from '@/lib/services/hajj-registration-form/registration-step-validation';
import {
  type HajjWizardConfig,
  wizardRules,
} from '@/lib/services/hajj-registration-form/wizard-config';

import { useHajjDocumentUpload } from './useHajjDocumentUpload';
import { type HajjRegistrationFormState } from './useHajjRegistrationForm';
import { useHajjRegistrationSubmit } from './useHajjRegistrationSubmit';

// Card #683: the wizard's controller: steps, per-step checks, field updates, uploads and submit.

type Position = { step: HajjWizardStep; personIndex: number };

function withPosition(form: HajjRegistrationForm, position: Position): HajjRegistrationForm {
  return { ...form, step: position.step, personIndex: position.personIndex };
}

function nextPosition(form: HajjRegistrationForm): Position {
  if (form.step === 3 && form.personIndex < form.persons.length - 1) {
    return { step: 3, personIndex: form.personIndex + 1 };
  }
  return {
    step: Math.min(form.step + 1, 4) as HajjWizardStep,
    personIndex: form.step === 2 ? 0 : form.personIndex,
  };
}

function previousPosition(form: HajjRegistrationForm): Position {
  if (form.step === 3 && form.personIndex > 0) {
    return { step: 3, personIndex: form.personIndex - 1 };
  }
  const step = Math.max(form.step - 1, 1) as HajjWizardStep;
  return { step, personIndex: step === 3 ? form.persons.length - 1 : 0 };
}

function stepErrors(form: HajjRegistrationForm, config: HajjWizardConfig): FieldErrors {
  if (form.step === 1) {
    return validatePartyStep(form.counts, config.maxPersons);
  }
  if (form.step === 2) {
    return validateMainApplicantStep(form);
  }
  return form.step === 3 ? validatePersonStep(form, form.personIndex, wizardRules(config)) : {};
}

/** Moves focus to the step heading whenever the step or the person changes. */
export function useStepFocus(form: HajjRegistrationForm) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isFirst = useRef(true);
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    headingRef.current?.focus();
    headingRef.current?.scrollIntoView({ block: 'start' });
  }, [form.step, form.personIndex]);
  return headingRef;
}

function useRegistrationStartEvent(config: HajjWizardConfig) {
  useEffect(() => {
    if (!config.isPreview) {
      trackGaEvent('hajj_registration_start', { season: config.seasonSlug });
    }
  }, [config.isPreview, config.seasonSlug]);
}

type FormUpdate = HajjRegistrationFormState['update'];
type SetErrors = (change: (current: FieldErrors) => FieldErrors) => void;

function useFieldSetters(update: FormUpdate, setErrors: SetErrors) {
  const setField = useCallback(
    (path: string, value: unknown) => {
      update((current) => withFieldValue(current, path, value));
      setErrors((current) => {
        const { [path]: _removed, ...rest } = current;
        return rest;
      });
    },
    [setErrors, update],
  );
  const setCounts = useCallback(
    (counts: PartyCounts) => {
      setErrors(() => ({}));
      update((current) => withCounts(current, counts));
    },
    [setErrors, update],
  );
  return { setField, setCounts };
}

function useSubmitTarget(config: HajjWizardConfig, state: HajjRegistrationFormState) {
  const router = useRouter();
  const { discard, update } = state;
  return useMemo(
    () => ({
      apiBase: hajjApiBasePath(config.orgSlug, config.seasonSlug),
      orgSlug: config.orgSlug,
      seasonSlug: config.seasonSlug,
      onSuccess: (registrationNumber: string) => {
        discard();
        router.push(`${config.basePath}/bedankt?nummer=${encodeURIComponent(registrationNumber)}`);
      },
      onPhotosExpired: () =>
        update((current) => withPosition(withoutDocuments(current), { step: 3, personIndex: 0 })),
    }),
    [config.basePath, config.orgSlug, config.seasonSlug, discard, router, update],
  );
}

function useWizardSubmit(
  config: HajjWizardConfig,
  state: HajjRegistrationFormState,
  setErrors: SetErrors,
) {
  const { form, update } = state;
  const submission = useHajjRegistrationSubmit(useSubmitTarget(config, state));
  const showErrors = useCallback(
    (found: FieldErrors) => {
      const location = locateFirstError(found);
      if (location) {
        update((current) => withPosition(current, location));
      }
      setErrors(() => found);
      return !!location;
    },
    [setErrors, update],
  );
  const submit = useCallback(
    async (honeypot: string) => {
      if (showErrors(validateWholeForm(form, wizardRules(config)))) {
        return;
      }
      const failure = await submission.submit(form, honeypot);
      if (failure?.kind === 'invalid') {
        showErrors(failure.fields);
      }
    },
    [config, form, showErrors, submission],
  );
  return { submit, submission };
}

function useStepMoves(
  config: HajjWizardConfig,
  state: HajjRegistrationFormState,
  setErrors: SetErrors,
) {
  const { form, update } = state;
  const goTo = useCallback(
    (position: Position) => {
      setErrors(() => ({}));
      update((current) => withPosition(current, position));
    },
    [setErrors, update],
  );
  const goNext = useCallback(() => {
    const found = stepErrors(form, config);
    setErrors(() => found);
    if (Object.keys(found).length) {
      return;
    }
    const prepared = form.step === 2 ? prefillMainApplicant(form) : form;
    update(() => withPosition(prepared, nextPosition(form)));
  }, [config, form, setErrors, update]);
  const goBack = useCallback(() => goTo(previousPosition(form)), [form, goTo]);
  return { goTo, goNext, goBack };
}

export function useHajjWizard(config: HajjWizardConfig, state: HajjRegistrationFormState) {
  const { form, update } = state;
  const [errors, setErrorState] = useState<FieldErrors>({});
  const setErrors: SetErrors = useCallback((change) => setErrorState(change), []);
  const uploads = useHajjDocumentUpload({
    apiBase: hajjApiBasePath(config.orgSlug, config.seasonSlug),
    form,
    update,
  });
  useRegistrationStartEvent(config);
  const { setField, setCounts } = useFieldSetters(update, setErrors);
  const moves = useStepMoves(config, state, setErrors);
  const { submit, submission } = useWizardSubmit(config, state, setErrors);
  return { form, errors, setField, setCounts, ...moves, submit, submission, uploads };
}

export type HajjWizardController = ReturnType<typeof useHajjWizard>;
