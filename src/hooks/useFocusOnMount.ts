'use client';

import { type RefObject, useEffect, useRef } from 'react';

/** Moves the focus to the element when it appears, for a panel that takes the place of another. */
export function useFocusOnMount<Element extends HTMLElement>(
  isWanted: boolean,
): RefObject<Element | null> {
  const elementRef = useRef<Element>(null);
  const wantsFocus = useRef(isWanted);
  useEffect(() => {
    if (wantsFocus.current) {
      elementRef.current?.focus();
    }
  }, []);
  return elementRef;
}
