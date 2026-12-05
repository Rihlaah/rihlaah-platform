'use client';

import { useEffect, useState } from 'react';

// True once the element with this id has scrolled out of view above the viewport.
// Without such an element (other pages) it stays true.
export function useHasScrolledPastElement(elementId: string): boolean {
  const [hasScrolledPast, setHasScrolledPast] = useState(false);
  useEffect(() => {
    const element = document.getElementById(elementId);
    if (!element) {
      setHasScrolledPast(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setHasScrolledPast(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [elementId]);
  return hasScrolledPast;
}
