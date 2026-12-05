'use client';

import { useCallback, useState } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { markRegisteredInGuide } from '@/lib/services/hajj-registration-form/guide-progress-after-registration';
import {
  type HajjApiFailure,
  submitHajjRegistrationRequest,
} from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjRegistrationForm,
  toRegistrationPayload,
} from '@/lib/services/hajj-registration-form/registration-form-state';

// Card #683: sends the registration and turns every answer into what the wizard shows next.

export type SubmitError =
  | { kind: 'duplicate'; message: string }
  | { kind: 'photos_expired'; message: string }
  | { kind: 'invalid'; message: string; fields: Record<string, string> }
  | { kind: 'other'; message: string };

export interface SubmitTarget {
  apiBase: string;
  orgSlug: string;
  seasonSlug: string;
  onSuccess: (registrationNumber: string) => void;
  onPhotosExpired: () => void;
}

function toSubmitError(failure: HajjApiFailure): SubmitError {
  if (failure.code === 'DUPLICATE') {
    return { kind: 'duplicate', message: failure.message };
  }
  if (failure.code === 'DRAFT_EXPIRED') {
    return { kind: 'photos_expired', message: failure.message };
  }
  if (failure.code === 'INVALID' && failure.fields) {
    return { kind: 'invalid', message: failure.message, fields: failure.fields };
  }
  return { kind: 'other', message: failure.message };
}

export function useHajjRegistrationSubmit(target: SubmitTarget) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<SubmitError | null>(null);

  const submit = useCallback(
    async (form: HajjRegistrationForm, honeypot: string): Promise<SubmitError | null> => {
      setIsSubmitting(true);
      setError(null);
      const result = await submitHajjRegistrationRequest(
        target.apiBase,
        toRegistrationPayload(form, honeypot),
      );
      if (result.ok) {
        trackGaEvent('hajj_registration_submit', {
          season: target.seasonSlug,
          persons: form.persons.length,
        });
        markRegisteredInGuide({
          storage: window.localStorage,
          orgSlug: target.orgSlug,
          seasonSlug: target.seasonSlug,
        });
        target.onSuccess(result.registration_number);
        return null;
      }
      const submitError = toSubmitError(result);
      if (submitError.kind === 'photos_expired') {
        target.onPhotosExpired();
      }
      setError(submitError);
      setIsSubmitting(false);
      return submitError;
    },
    [target],
  );

  return { submit, isSubmitting, error, clearError: () => setError(null) };
}
