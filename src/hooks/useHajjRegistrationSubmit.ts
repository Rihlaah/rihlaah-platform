'use client';

import { useCallback, useState } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import {
  type HajjApiFailure,
  submitHajjRegistrationRequest,
} from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjRegistrationForm,
  toRegistrationPayload,
} from '@/lib/services/hajj-registration-form/registration-form-state';

import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';

// Card #683: sends the registration and turns every answer into what the form shows next.

export type SubmitError =
  | { kind: 'duplicate'; message: string }
  | { kind: 'photos_expired'; message: string }
  | { kind: 'invalid'; message: string; fields: Record<string, string> }
  | { kind: 'other'; message: string };

export interface SubmitTarget {
  apiBase: string;
  seasonSlug: string;
  onSuccess: (registration: DeviceRegistration) => void;
  onPhotosExpired: () => void;
}

// Card #687: why a send was refused: the first refused field, or duplicate / draft_expired / server.
function submitErrorTargetOf(error: SubmitError): string {
  switch (error.kind) {
    case 'duplicate':
      return 'duplicate';
    case 'photos_expired':
      return 'draft_expired';
    case 'invalid':
      return Object.keys(error.fields)[0] ?? 'server';
    default:
      return 'server';
  }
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
          companions: form.companion_count,
        });
        target.onSuccess({
          registrationNumber: result.registration_number,
          companionCount: form.companion_count,
        });
        return null;
      }
      const submitError = toSubmitError(result);
      trackHajjEvent('submit_error', { target: submitErrorTargetOf(submitError) });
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
