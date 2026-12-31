'use client';

import { useState } from 'react';

import { useIsHydrated } from '@/hooks/useIsHydrated';

import type {
  OverviewItemView,
  OverviewSectionView,
} from '@/lib/services/hajj-overview/overview-section-view';

// The controls of the packages table: the shown room type, the sorting and the open rows.

export type PackageSort = 'order' | 'price';

function priceFor(item: OverviewItemView, room: string | null): number {
  return item.prices.find((price) => price.room === room)?.value ?? Number.MAX_VALUE;
}

/** The given order, or by the price of the shown room type with rows without one last. */
function sorted(items: OverviewItemView[], sort: PackageSort, room: string | null) {
  return sort === 'order'
    ? items
    : [...items].sort((first, second) => priceFor(first, room) - priceFor(second, room));
}

function toggled(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids);
  if (!next.delete(id)) {
    next.add(id);
  }
  return next;
}

export function useHajjPackagesTable(view: OverviewSectionView) {
  const [room, setRoom] = useState(view.roomTypes[0]?.key ?? null);
  const [sort, setSort] = useState<PackageSort>('order');
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
  const isReady = useIsHydrated();
  return {
    room,
    setRoom,
    sort,
    setSort,
    isReady,
    items: sorted(view.items, sort, room),
    isOpen: (id: string) => openIds.has(id),
    toggle: (id: string) => setOpenIds((current) => toggled(current, id)),
  };
}

export type HajjPackagesTable = ReturnType<typeof useHajjPackagesTable>;
