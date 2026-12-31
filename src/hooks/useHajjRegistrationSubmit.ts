'use client';

import { useCallback, useState } from 'react';

import { trackGaEvent } from '@/lib/analytics/ga';
import {
  absentPhotosOf,
  type HajjPhotoField,
  unsentPhotosOf,
} from '@/lib/hajj-photo/unsent-photos';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import {
  type HajjApiFailure,
  type HajjFailureFallback,
  submitHajjRegistrationRequest,
} from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjRegistrationForm,
  toRegistrationPayload,
} from '@/lib/services/hajj-registration-form/registration-form-state';

import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';
import type { HajjCustomQuestion } from '@/lib/types/hajj';
import type { HajjSeasonFeatures } from '@/lib/types/hajj-season-features';

// Card #683: sends the registration and turns every answer into what the form shows next.

// `message` is the sentence of the server (in the language of the request); without one, `fallback`
// names the sentence the page writes itself.
interface SubmitErrorText {
  message: string;
  fallback?: HajjFailureFallback;
}

export type SubmitError =
  | ({ kind: 'duplicate' } & SubmitErrorText)
  | ({ kind: 'photos_expired' } & SubmitErrorText)
  | ({ kind: 'invalid'; fields: Record<string, string> } & SubmitErrorText)
  | ({ kind: 'other' } & SubmitErrorText);

export interface SubmitTarget {
  apiBase: string;
  seasonSlug: string;
  features: HajjSeasonFeatures;
  customQuestions: HajjCustomQuestion[];
  onSuccess: (registration: DeviceRegistration) => void;
  onPhotosExpired: () => void;
  // Set when the confirmation names every one of these photos that is absent, not only a failed one.
  askedPhotos?: HajjPhotoField[];
}

// Only said when a photo is missing: an ordinary registration hands over what it always did.
function missingPhotosOf(
  form: HajjRegistrationForm,
  { askedPhotos }: SubmitTarget,
): Pick<DeviceRegistration, 'missingPhotos'> {
  const missingPhotos = askedPhotos ? absentPhotosOf(form, askedPhotos) : unsentPhotosOf(form);
  return missingPhotos.length ? { missingPhotos } : {};
}

// Card #687: why a send was refused: the first refused field, or duplicate / draft_expired / server.
function submitErrorTargetOf(error: SubmitError, code: string | null): string {
  if (code === 'DUPLICATE') {
    return 'duplicate';
  }
  switch (error.kind) {
    case 'photos_expired':
      return 'draft_expired';
    case 'invalid':
      return Object.keys(error.fields)[0] ?? 'server';
    default:
      return 'server';
  }
}

function toSubmitError(failure: HajjApiFailure): SubmitError {
  const text = { message: failure.message, fallback: failure.fallback };
  if (failure.code === 'DRAFT_EXPIRED') {
    return { kind: 'photos_expired', ...text };
  }
  // A passport number that is used already comes with its field (card #764).
  if (failure.fields && (failure.code === 'INVALID' || failure.code === 'DUPLICATE')) {
    return { kind: 'invalid', fields: failure.fields, ...text };
  }
  if (failure.code === 'DUPLICATE') {
    return { kind: 'duplicate', ...text };
  }
  return { kind: 'other', ...text };
}

export function useHajjRegistrationSubmit(target: SubmitTarget) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<SubmitError | null>(null);

  const submit = useCallback(
    async (
      form: HajjRegistrationForm,
      honeypot: string,
      potentialToken: string | null,
    ): Promise<SubmitError | null> => {
      setIsSubmitting(true);
      setError(null);
      const result = await submitHajjRegistrationRequest(target.apiBase, {
        ...toRegistrationPayload(form, honeypot, target),
        ...(potentialToken ? { potential_token: potentialToken } : {}),
      });
      if (result.ok) {
        trackGaEvent('hajj_registration_submit', {
          season: target.seasonSlug,
          companions: form.companion_count,
        });
        target.onSuccess({
          registrationNumber: result.registration_number,
          companionCount: form.companion_count,
          ...missingPhotosOf(form, target),
        });
        return null;
      }
      const submitError = toSubmitError(result);
      trackHajjEvent('submit_error', { target: submitErrorTargetOf(submitError, result.code) });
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
