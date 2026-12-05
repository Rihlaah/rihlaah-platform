import { storageKeyFor } from '@/lib/services/hajj/guide-state';

// Card #683: after a successful registration the step guide on the landing page shows steps 1
// (aanmelden) and 2 (documenten klaarzetten) as done and opens step 3. Merges into whatever the
// guide already stored; never throws (localStorage can be unavailable).

const REGISTERED_STEP_KEYS = ['aanmelden', 'documenten-klaarzetten'];
export const NEXT_GUIDE_STEP_KEY = 'nusuk-account';
export const NEXT_GUIDE_STEP_HASH = '#stap-3-nusuk-account';

interface StoredGuideProgress {
  current?: string;
  done?: Record<string, boolean>;
  checks?: Record<string, boolean>;
}

function readProgress(storage: Storage, key: string): StoredGuideProgress {
  try {
    const parsed = JSON.parse(storage.getItem(key) ?? '{}') as StoredGuideProgress | null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function markRegisteredInGuide(input: {
  storage: Storage;
  orgSlug: string;
  seasonSlug: string;
}): void {
  try {
    const key = storageKeyFor(input.orgSlug, input.seasonSlug);
    const progress = readProgress(input.storage, key);
    const done = { ...(progress.done ?? {}) };
    REGISTERED_STEP_KEYS.forEach((stepKey) => {
      done[stepKey] = true;
    });
    const next = { current: NEXT_GUIDE_STEP_KEY, done, checks: progress.checks ?? {} };
    input.storage.setItem(key, JSON.stringify(next));
  } catch {
    // The guide simply starts where it was.
  }
}
