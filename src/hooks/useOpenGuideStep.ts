'use client';

import { useSyncExternalStore } from 'react';

// Card #683: the key of the step the Hajj guide has open, for components outside the guide (the
// sticky actions in the page shell). Null until the guide has restored its progress, and on pages
// without a guide.

let openStepKey: string | null = null;
const listeners = new Set<() => void>();

export function publishOpenGuideStep(stepKey: string): void {
  if (stepKey === openStepKey) {
    return;
  }
  openStepKey = stepKey;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOpenGuideStep(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => openStepKey,
    () => null,
  );
}
