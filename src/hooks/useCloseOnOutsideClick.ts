'use client';

import { type RefObject, useEffect } from 'react';

/** Calls `onClose` for a mouse press outside `containerRef` while `isOpen`. */
export function useCloseOnOutsideClick(
  containerRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [containerRef, isOpen, onClose]);
}
