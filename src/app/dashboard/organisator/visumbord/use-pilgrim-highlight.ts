'use client';

import { useEffect, useRef } from 'react';

const HIGHLIGHT_CLASSES = ['ring-2', 'ring-yellow-400'];
const HIGHLIGHT_DURATION_MS = 3000;

interface PilgrimHighlightTarget {
  tripId: string | null;
  pilgrimId: string | null;
  isTripExpanded: boolean;
}

function findPilgrimCard(tripId: string, pilgrimId: string): HTMLElement | null {
  const section = document.getElementById(`trip-${tripId}`);
  return (
    section?.querySelector<HTMLElement>(`[data-pilgrim-id="${CSS.escape(pilgrimId)}"]`) ?? null
  );
}

/** Scrolls the `?pilgrim=` card of the `?trip=` section into view and briefly highlights it. */
export function usePilgrimHighlight({ tripId, pilgrimId, isTripExpanded }: PilgrimHighlightTarget) {
  const handledRef = useRef(false);
  useEffect(() => {
    if (handledRef.current || !tripId || !pilgrimId || !isTripExpanded) {
      return;
    }
    const card = findPilgrimCard(tripId, pilgrimId);
    if (!card) {
      return;
    }
    handledRef.current = true;
    card.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    card.classList.add(...HIGHLIGHT_CLASSES);
    setTimeout(() => card.classList.remove(...HIGHLIGHT_CLASSES), HIGHLIGHT_DURATION_MS);
  }, [tripId, pilgrimId, isTripExpanded]);
}
