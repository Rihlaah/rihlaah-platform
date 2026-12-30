'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { isFilled } from '@/lib/services/hajj-potentials/potential-fields';
import { askForPackage, type HajjAdded } from '@/hooks/useHajjAddRegistration';
import { useHajjPotentialRequests } from '@/hooks/useHajjPotentialRequests';

import type { HajjPotentialEdits } from '@/hooks/useHajjPotentialEdits';
import type { AddedHajjRegistration } from '@/lib/services/hajj-registration-actions/manual-add-service';

// Card #860: "Verplaatsen naar aanmeldingen": save, move, and mark what the registration misses.

export interface HajjMoveRefusal {
  message: string;
  /** The refused inputs, as paths. */
  fields: string[];
}

function isPathFilled(values: HajjPotentialEdits['values'], path: string): boolean {
  const [name, id] = path.split('.');
  const value = (values as Record<string, unknown>)[name];
  return isFilled(id ? (value as Record<string, unknown> | undefined)?.[id] : value);
}

export function useHajjPotentialMove(potentialId: string, edits: HajjPotentialEdits) {
  const translate = useTranslations('hajj.dashboard.potentials');
  const { send, refreshList } = useHajjPotentialRequests(potentialId);
  const [moving, setMoving] = useState(false);
  const [refusal, setRefusal] = useState<HajjMoveRefusal | null>(null);
  const [moved, setMoved] = useState<HajjAdded | null>(null);

  const attempt = async (askPackage: boolean) => {
    const email = String(edits.values.email ?? '').trim();
    if (!(await edits.save())) {
      setRefusal({ message: translate('detail.saveFailed'), fields: [] });
      return;
    }
    const result = await send<AddedHajjRegistration>('POST', '/registration');
    if (!result?.ok) {
      const message = result?.message ?? translate('move.failed');
      setRefusal({ message, fields: result?.fields ?? [] });
      return;
    }
    const question = askPackage ? await askForPackage(result.data.id) : 'notAsked';
    setMoved({ ...result.data, email, question });
    await refreshList();
  };

  const move = async (askPackage: boolean) => {
    setMoving(true);
    setRefusal(null);
    await attempt(askPackage);
    setMoving(false);
  };

  /** What to say at a refused input; undefined for the others. */
  const problemOf = (path: string): string | undefined => {
    if (!refusal?.fields.includes(path)) {
      return undefined;
    }
    return translate(isPathFilled(edits.values, path) ? 'detail.check' : 'detail.required');
  };

  return { move, moving, refusal, moved, problemOf };
}

export type HajjPotentialMove = ReturnType<typeof useHajjPotentialMove>;
