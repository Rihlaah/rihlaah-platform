'use client';

import { useState } from 'react';

import { isOpenRegistration } from '@/lib/services/hajj-dashboard/registration-status';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Cards #772 and #764: the registrations picked in the list. A row that was closed meanwhile drops
// out by itself; a picked row of another page stays.

type Rows = HajjRegistrationListRow[];

export function useHajjSelection(rows: Rows) {
  const [picked, setPicked] = useState<ReadonlyMap<string, HajjRegistrationListRow>>(new Map());
  const latest = new Map(rows.map((row) => [row.id, row]));
  const selected = [...picked.values()]
    .map((row) => latest.get(row.id) ?? row)
    .filter((row) => isOpenRegistration(row.status));
  const selectable = rows.filter((row) => isOpenRegistration(row.status));
  const isPageSelected = selectable.length > 0 && selectable.every((row) => picked.has(row.id));

  const add = (added: Rows) =>
    setPicked((current) => new Map([...current, ...added.map((row) => [row.id, row] as const)]));
  const remove = (removed: Rows) =>
    setPicked((current) => {
      const gone = new Set(removed.map((row) => row.id));
      return new Map([...current].filter(([id]) => !gone.has(id)));
    });

  return {
    selected,
    isPageSelected,
    isSelected: (id: string) => picked.has(id),
    toggle: (row: HajjRegistrationListRow) => (picked.has(row.id) ? remove([row]) : add([row])),
    togglePage: () => (isPageSelected ? remove(selectable) : add(selectable)),
    add,
    clear: () => setPicked(new Map()),
  };
}

export type HajjSelection = ReturnType<typeof useHajjSelection>;
