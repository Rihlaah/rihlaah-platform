'use client';

import { type KeyboardEvent, useEffect, useRef } from 'react';

// A dialog with two buttons: the focus starts on the first and stays between them, and Escape is
// the first one.
export function useTwoButtonDialog(onBack: () => void) {
  const first = useRef<HTMLButtonElement>(null);
  const last = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onBack();
      return;
    }
    const edge = event.shiftKey ? first.current : last.current;
    if (event.key === 'Tab' && document.activeElement === edge) {
      event.preventDefault();
      (event.shiftKey ? last.current : first.current)?.focus();
    }
  };
  return { first, last, onKeyDown };
}
