'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

interface PhotoBlockInput {
  // The stored form is back, so it is known whether it holds a photo.
  isRestored: boolean;
  hasRestoredPhoto: boolean;
  // Something inside the block needs the visitor: a photo error or an expired photo.
  needsAttention: boolean;
  // Counts the refused sends: each one opens the block again.
  attempt: number;
}

// Card #861: whether the block with the optional photos is open. Closed by default; it opens by
// itself when there is something in it the visitor has to see.
export function usePhotoBlock(input: PhotoBlockInput) {
  const { isRestored, hasRestoredPhoto, needsAttention, attempt } = input;
  const [isOpen, setIsOpen] = useState(false);
  const hasSeenRestore = useRef(false);

  useEffect(() => {
    if (isRestored && !hasSeenRestore.current) {
      hasSeenRestore.current = true;
      if (hasRestoredPhoto) {
        setIsOpen(true);
      }
    }
  }, [isRestored, hasRestoredPhoto]);

  useEffect(() => {
    if (needsAttention) {
      setIsOpen(true);
    }
  }, [needsAttention, attempt]);

  const toggle = useCallback(() => setIsOpen((current) => !current), []);
  // Rendered at once, so the caller can focus or jump to something inside the block.
  const open = useCallback(() => flushSync(() => setIsOpen(true)), []);
  return { isOpen, toggle, open };
}

export type PhotoBlockController = ReturnType<typeof usePhotoBlock>;
