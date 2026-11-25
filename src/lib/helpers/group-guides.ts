import type { GroupGuide } from '@/lib/types';

export const NO_GROUP_GUIDE_LABEL = 'Geen begeleider toegewezen';

/** "Voornaam Achternaam" of one guide. */
export function formatGuideName(guide: Pick<GroupGuide, 'first_name' | 'last_name'>): string {
  return `${guide.first_name ?? ''} ${guide.last_name ?? ''}`.trim();
}

/** Every guide of a group, comma-separated; the empty label when there are none. */
export function formatGroupGuideNames(guides: GroupGuide[] | null | undefined): string {
  const names = (guides ?? []).map(formatGuideName).filter((name) => name.length > 0);
  return names.length > 0 ? names.join(', ') : NO_GROUP_GUIDE_LABEL;
}

/** The guide ids of a group, for seeding the multi-select. */
export function groupGuideIds(guides: GroupGuide[] | null | undefined): string[] {
  return (guides ?? []).map((guide) => guide.id);
}

/** Adds the id when missing, removes it when present. */
export function toggleGuideId(selectedIds: string[], guideId: string): string[] {
  return selectedIds.includes(guideId)
    ? selectedIds.filter((selectedId) => selectedId !== guideId)
    : [...selectedIds, guideId];
}
