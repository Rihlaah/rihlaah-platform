'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { unsentPhotosOf } from '@/lib/hajj-photo/unsent-photos';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import { hajjPotentialStorageKey } from '@/lib/services/hajj-potential-capture/potential-token-store';
import { createPotentialTransport } from '@/lib/services/hajj-potential-capture/potential-transport';
import { hajjApiBasePath } from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjRegistrationFormConfig,
  registrationRulesOf,
} from '@/lib/services/hajj-registration-form/registration-form-config';
import {
  clampCompanionCount,
  type EditableField,
  type HajjRegistrationForm,
  toRegistrationPayload,
  withAnswer,
  withField,
  withOnlyOwnDraftDocuments,
  withoutDocuments,
  withoutRefusedDocuments,
  withRegisteredForDefault,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import {
  type FieldErrors,
  validateRegistrationForm,
} from '@/lib/services/hajj-registration-form/registration-form-validation';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';

import { useHajjDocumentUpload } from './useHajjDocumentUpload';
import { useHajjPotentialSender } from './useHajjPotentialSender';
import { type HajjRegistrationFormState } from './useHajjRegistrationForm';
import { useHajjRegistrationSubmit } from './useHajjRegistrationSubmit';

import type { Translate } from '@/lib/i18n/translate';
import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';
import type { HajjFormAnswers } from '@/lib/services/hajj-registration-form/registration-form-answers';

// Card #683: the controller of the short registration form in guide step 1: field updates, the
// check before sending, the photo uploads and the submit.

type SetErrors = (change: (current: FieldErrors) => FieldErrors) => void;

function useVisibleErrors(errors: FieldErrors, form: HajjRegistrationForm) {
  return useMemo(() => withoutAnsweredDocumentErrors(errors, form), [errors, form]);
}

/** Shows the fields the API refused, at the form. */
function useRefusedFields(
  update: HajjRegistrationFormState['update'],
  showErrors: (found: FieldErrors) => void,
) {
  return (fields: Record<string, string>) => {
    update((current) => withoutRefusedDocuments(current, Object.keys(fields)));
    showErrors(fields);
  };
}

// A photo added after a failed send, or one that failed to upload, answers its error: drop it from the fields and the summary
// (filtered, so the summary keeps the order of the form).
function withoutAnsweredDocumentErrors(errors: FieldErrors, form: HajjRegistrationForm) {
  const unsent: string[] = unsentPhotosOf(form);
  const isAnswered = (field: string) =>
    (field === 'photo_path' || field === 'passport_path') &&
    (!!form[field] || unsent.includes(field));
  return Object.fromEntries(Object.entries(errors).filter(([field]) => !isAnswered(field)));
}

/** Reports the start of a registration once, at the first thing the visitor fills in. */
function useRegistrationStartEvent(config: HajjRegistrationFormConfig) {
  const hasStarted = useRef(false);
  return useCallback(() => {
    if (hasStarted.current || config.isPreview) {
      return;
    }
    hasStarted.current = true;
    trackGaEvent('hajj_registration_start', { season: config.seasonSlug });
    trackHajjEvent('form_start');
  }, [config.isPreview, config.seasonSlug]);
}

// Card #687: the press of the submit button, and the first field the check refuses (if any).
function validateAndReport(
  form: HajjRegistrationForm,
  config: HajjRegistrationFormConfig,
  translate: Translate,
) {
  trackHajjEvent('submit_attempt');
  const found = validateRegistrationForm(form, registrationRulesOf(config), translate);
  const [firstField] = Object.keys(found);
  if (firstField) {
    trackHajjEvent('submit_error', { target: firstField });
  }
  return found;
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

function withoutCustomErrors(errors: FieldErrors): FieldErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(([path]) => !path.startsWith('custom_answers.')),
  );
}

function useAnswerSetter(
  config: HajjRegistrationFormConfig,
  update: HajjRegistrationFormState['update'],
  setErrors: SetErrors,
) {
  const reportStart = useRegistrationStartEvent(config);
  return useCallback(
    <Key extends keyof HajjFormAnswers>(key: Key, value: HajjFormAnswers[Key]) => {
      reportStart();
      update((current) => withAnswer(current, key, value));
      setErrors((current) => {
        const { [key]: _removed, ...rest } = current;
        return key === 'custom' ? withoutCustomErrors(rest) : rest;
      });
    },
    [reportStart, setErrors, update],
  );
}

function useCompanionCountSetter(
  config: HajjRegistrationFormConfig,
  setField: ReturnType<typeof useFieldSetter>,
) {
  return useCallback(
    (count: number) =>
      setField('companion_count', clampCompanionCount(count, maxCompanionsOf(config))),
    [config, setField],
  );
}

function useSubmitTarget(
  config: HajjRegistrationFormConfig,
  state: HajjRegistrationFormState,
  onRegistered: (registration: DeviceRegistration) => void,
) {
  const { discard, update } = state;
  return useMemo(
    () => ({
      apiBase: hajjApiBasePath(config.orgSlug, config.seasonSlug),
      seasonSlug: config.seasonSlug,
      features: config.features,
      customQuestions: config.customQuestions,
      onSuccess: (registration: DeviceRegistration) => {
        discard();
        onRegistered(registration);
      },
      onPhotosExpired: () => update(withoutDocuments),
    }),
    [
      config.orgSlug,
      config.seasonSlug,
      config.features,
      config.customQuestions,
      discard,
      onRegistered,
      update,
    ],
  );
}

/** Card #860: what the visitor typed so far, on the server. Null in a preview or a closed season. */
function usePotential(
  config: HajjRegistrationFormConfig,
  form: HajjRegistrationForm,
  { honeypot, isRestored }: { honeypot: string; isRestored: boolean },
) {
  const { orgSlug, seasonSlug, isOpen, isPreview } = config;
  const transport = useMemo(
    () =>
      isOpen && !isPreview
        ? createPotentialTransport(`${hajjApiBasePath(orgSlug, seasonSlug)}/potentials`)
        : null,
    [orgSlug, seasonSlug, isOpen, isPreview],
  );
  return useHajjPotentialSender({
    storageKey: hajjPotentialStorageKey(orgSlug, seasonSlug),
    transport,
    registration: toRegistrationPayload(form, honeypot, config),
    isRestored,
  });
}

type Potential = ReturnType<typeof usePotential>;

/** Sends the registration; saves of the potential wait for the answer. */
function useSend(
  { config, state, onRegistered, honeypot }: HajjRegistrationInput,
  potential: Potential,
) {
  const finish = useCallback(
    (registration: DeviceRegistration) => {
      potential?.finish();
      onRegistered(registration);
    },
    [potential, onRegistered],
  );
  const submission = useHajjRegistrationSubmit(useSubmitTarget(config, state, finish));
  const { submit } = submission;
  const send = useCallback(
    async (form: HajjRegistrationForm) => {
      potential?.pause();
      const failure = await submit(form, honeypot, potential?.token ?? null);
      if (failure) {
        potential?.resume();
      }
      return failure;
    },
    [honeypot, potential, submit],
  );
  return { submission, send };
}

function useFormErrors() {
  const [errors, setErrorState] = useState<FieldErrors>({});
  // Counts the sends that ended in field errors: each one moves the focus to the summary again.
  const [failedAttempts, setFailedAttempts] = useState(0);
  const setErrors: SetErrors = useCallback((change) => setErrorState(change), []);
  const showErrors = useCallback((found: FieldErrors) => {
    setErrorState(found);
    setFailedAttempts((count) => count + 1);
  }, []);
  return { errors, failedAttempts, setErrors, showErrors };
}

interface HajjRegistrationInput {
  config: HajjRegistrationFormConfig;
  state: HajjRegistrationFormState;
  onRegistered: (registration: DeviceRegistration) => void;
  // The hajj.public.validation translator: the field messages follow the visitor's language.
  translate: Translate;
  // "Nog iemand aanmelden": the person is not preselected.
  isAnother: boolean;
  // The hidden `website` field.
  honeypot: string;
}

export function useHajjRegistration(input: HajjRegistrationInput) {
  const { config, state, translate, isAnother, honeypot } = input;
  const { update, isRestored } = state;
  const form = withRegisteredForDefault(state.form, isAnother);
  const { errors, failedAttempts, setErrors, showErrors } = useFormErrors();
  const setField = useFieldSetter(config, update, setErrors);
  const setAnswer = useAnswerSetter(config, update, setErrors);
  const uploads = useHajjDocumentUpload({
    apiBase: hajjApiBasePath(config.orgSlug, config.seasonSlug),
    form,
    update,
  });
  const potential = usePotential(config, form, { honeypot, isRestored });
  const { submission, send } = useSend(input, potential);
  const showRefused = useRefusedFields(update, showErrors);

  const submit = useCallback(async () => {
    const checked = withOnlyOwnDraftDocuments(form);
    if (checked !== form) {
      update(() => checked);
    }
    const found = validateAndReport(checked, config, translate);
    if (Object.keys(found).length) {
      showErrors(found);
      return;
    }
    const failure = await send(checked);
    if (failure?.kind === 'invalid') {
      showRefused(failure.fields);
    }
  }, [config, form, showErrors, showRefused, send, translate, update]);

  const setCompanionCount = useCompanionCountSetter(config, setField);
  return {
    form,
    errors: useVisibleErrors(errors, form),
    failedAttempts,
    setField,
    setAnswer,
    setCompanionCount,
    submit,
    submission,
    uploads,
    potential,
  };
}

export type HajjRegistrationController = ReturnType<typeof useHajjRegistration>;
