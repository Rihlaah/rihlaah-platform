'use client';

import { useCallback, useRef } from 'react';

// Card #757: the cover and gallery photos the organizer removed during an edit.
// They are only remembered: the files are deleted after the save succeeded, and
// forgotten when the edit is cancelled. A ref, because nothing renders from it.
export function useRemovedTripPhotoUrls() {
  const removed = useRef<string[]>([]);

  const remember = useCallback((url: string) => {
    if (!removed.current.includes(url)) {
      removed.current = [...removed.current, url];
    }
  }, []);

  const forget = useCallback(() => {
    removed.current = [];
  }, []);

  const take = useCallback(() => {
    const urls = removed.current;
    removed.current = [];
    return urls;
  }, []);

  return { remember, forget, take };
}
