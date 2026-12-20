'use client';

import { useCallback, useState } from 'react';

import {
  type AccommodationImageOwner,
  uploadAccommodationImage,
} from '@/lib/booking-settings/accommodation-image';
import { useTripPhotoProblemMessage } from '@/hooks/useTripPhotoList';

// Card #787: uploads the one image of an accommodation (or the organisation's
// default) and hands its URL over; the URL is saved when the organizer saves.

const ONE_IMAGE = 1;

interface AccommodationImageUploadOptions {
  owner: AccommodationImageOwner | null;
  onUploaded: (url: string) => void;
  onError: (message: string | null) => void;
}

export function useAccommodationImageUpload(options: AccommodationImageUploadOptions) {
  const { owner, onUploaded, onError } = options;
  const describeProblem = useTripPhotoProblemMessage(ONE_IMAGE);
  const [busy, setBusy] = useState(false);

  const addFiles = useCallback(
    async (files: File[]) => {
      const [file] = files;
      if (!owner || !file) {
        return;
      }
      setBusy(true);
      onError(null);
      try {
        const outcome = await uploadAccommodationImage({ owner, file });
        if (outcome.url) {
          onUploaded(outcome.url);
        }
        if (outcome.problem) {
          onError(describeProblem(outcome.problem));
        }
      } finally {
        setBusy(false);
      }
    },
    [owner, onUploaded, onError, describeProblem],
  );

  return { busy, addFiles };
}
