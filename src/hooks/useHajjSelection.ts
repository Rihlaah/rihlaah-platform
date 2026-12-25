'use client';

import { useState } from 'react';

import { canConvertRegistration } from '@/lib/services/hajj-dashboard/registration-status';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #772: the registrations picked in the list for the bulk conversion. A row that is no longer
// shown, or can no longer be converted, drops out by itself.
export function useHajjSelection(rows: HajjRegistrationListRow[]) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const selected = rows.filter((row) => canConvertRegistration(row.status) && picked.has(row.id));
  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  const clear = () => setPicked(new Set());
  return { selected, isSelected: (id: string) => picked.has(id), toggle, clear };
}

export type HajjSelection = Pick<ReturnType<typeof useHajjSelection>, 'isSelected' | 'toggle'>;
