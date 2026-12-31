'use client';

import { useState } from 'react';

import { diffFields, mergeFields } from '@/lib/services/hajj-potentials/potential-fields';
import { useHajjPotentialRequests } from '@/hooks/useHajjPotentialRequests';

import type {
  HajjPotentialDetail,
  HajjPotentialFields,
} from '@/lib/services/hajj-potentials/potential-types';

// Card #860: what the organiser changed and has not saved yet. Only that is kept apart from the
// data that was read, so reading it again never wipes what is being typed.

export type HajjPotentialSaveState = 'idle' | 'saving' | 'saved' | 'failed';

/** The changes that were not typed over while they were being saved. */
function unsavedAfter(current: HajjPotentialFields, sent: HajjPotentialFields) {
  const sentValues = sent as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(current).filter(([name, value]) => sentValues[name] !== value),
  ) as HajjPotentialFields;
}

export function useHajjPotentialEdits(potential: HajjPotentialDetail) {
  const [edits, setEdits] = useState<HajjPotentialFields>({});
  const [state, setState] = useState<HajjPotentialSaveState>('idle');
  const { send, refresh } = useHajjPotentialRequests(potential.id);
  const shown = mergeFields(potential.typed, potential.corrections);
  const changed = diffFields(shown, edits);
  const isDirty = Object.keys(changed).length > 0;

  const change = (part: HajjPotentialFields) => {
    setState('idle');
    setEdits((current) => ({ ...current, ...part }));
  };

  /** Saves only what was changed; true when nothing is left to save. */
  const save = async (): Promise<boolean> => {
    if (!isDirty) {
      return true;
    }
    setState('saving');
    const sent = edits;
    const result = await send('PATCH', '', { corrections: changed });
    if (!result?.ok) {
      setState('failed');
      return false;
    }
    await refresh();
    setEdits((current) => unsavedAfter(current, sent));
    setState('saved');
    return true;
  };

  return { values: mergeFields(shown, edits), change, save, isDirty, state };
}

export type HajjPotentialEdits = ReturnType<typeof useHajjPotentialEdits>;
