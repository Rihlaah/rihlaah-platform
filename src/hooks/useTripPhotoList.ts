'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  addImageUrls,
  moveImageUrl,
  removeImageUrlAt,
  slotsLeft,
} from '@/lib/booking-settings/trip-photo-lists';
import {
  type TripPhotoKind,
  type TripPhotoProblem,
  uploadTripPhotos,
} from '@/lib/booking-settings/trip-photo-upload';

// Card #757: the actions of a list of trip photos (cover or gallery) in the
// booking settings. Changes are handed over as functional updates of the list,
// so a slow upload never overwrites what the organizer changed meanwhile.

type UrlListUpdate = (urls: string[]) => string[];

interface TripPhotoListOptions {
  tripId: string | undefined;
  kind: TripPhotoKind;
  urls: string[];
  max: number;
  onChange: (update: UrlListUpdate) => void;
  onError: (message: string | null) => void;
  /** Called with the address of a photo the organizer took out of the list. */
  onRemoved?: (url: string) => void;
}

/** The message of a refused or failed trip photo upload, in the page's language. */
export function useTripPhotoProblemMessage(max: number): (problem: TripPhotoProblem) => string {
  const translate = useTranslations('trips.detail.bookingSettings');
  return useCallback(
    (problem) => {
      switch (problem.kind) {
        case 'imageType':
          return translate('errors.photoType');
        case 'imageTooLarge':
          return translate('errors.imageTooLarge');
        case 'tooMany':
          return translate('tooManyPhotos', { count: problem.fit, max });
        case 'server':
          return problem.message ?? translate('errors.uploadFailed');
      }
    },
    [translate, max],
  );
}

export function useTripPhotoList(options: TripPhotoListOptions) {
  const { tripId, kind, urls, max, onChange, onError, onRemoved } = options;
  const describeProblem = useTripPhotoProblemMessage(max);
  const [busy, setBusy] = useState(false);

  const addFiles = useCallback(
    async (files: File[]) => {
      if (!tripId) {
        return;
      }
      setBusy(true);
      onError(null);
      try {
        const outcome = await uploadTripPhotos({
          tripId,
          kind,
          files,
          slots: slotsLeft(urls, max),
        });
        if (outcome.urls.length > 0) {
          onChange((current) => addImageUrls(current, outcome.urls, max));
        }
        if (outcome.problem) {
          onError(describeProblem(outcome.problem));
        }
      } finally {
        setBusy(false);
      }
    },
    [tripId, kind, urls, max, onChange, onError, describeProblem],
  );

  const remove = useCallback(
    (index: number) => {
      const removedUrl = urls[index];
      if (removedUrl) {
        onRemoved?.(removedUrl);
      }
      onChange((current) => removeImageUrlAt(current, index));
    },
    [urls, onChange, onRemoved],
  );

  const move = useCallback(
    (index: number, direction: -1 | 1) =>
      onChange((current) => moveImageUrl(current, index, direction)),
    [onChange],
  );

  return { busy, addFiles, remove, move };
}
