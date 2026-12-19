// "Verder op een ander apparaat": the progress as a short link hash, #verder=4.1-2-3 (the open step,
// then the steps that are done). No personal details, no registration number.

import type { GuideProgress, GuideStepRef } from '@/lib/services/hajj/guide-state';

const PATTERN = /^#verder=(\d{1,2})\.((?:\d{1,2}(?:-\d{1,2})*)?)$/;

export function progressCode(steps: GuideStepRef[], progress: GuideProgress): string {
  const current = steps.find((step) => step.key === progress.current)?.number ?? 1;
  const done = steps.filter((step) => progress.done[step.key]).map((step) => step.number);
  return `${current}.${done.join('-')}`;
}

/** The stored progress with the steps of the link added; the link decides which step is open. */
export function progressFromHash(
  hash: string,
  steps: GuideStepRef[],
  stored: GuideProgress,
): { progress: GuideProgress; isFromHash: boolean } {
  const match = PATTERN.exec(hash);
  if (!match) {
    return { progress: stored, isFromHash: false };
  }
  const numbers = match[2].split('-').map(Number);
  const done = steps.filter((step) => numbers.includes(step.number)).map((step) => step.key);
  const current = steps.find((step) => step.number === Number(match[1]))?.key ?? stored.current;
  return {
    progress: {
      ...stored,
      current,
      done: { ...stored.done, ...Object.fromEntries(done.map((key) => [key, true])) },
    },
    isFromHash: true,
  };
}
