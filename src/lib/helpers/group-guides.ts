import { dutchText } from '@/lib/i18n/dutch-text';
import { joinNames } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { GroupGuide } from '@/lib/types';

/**
 * The guides of a group, embedded through the group_guides table itself. Never embed them
 * many-to-many (guides!group_guides): every app_vN contract schema has a group_guides view, so
 * PostgREST finds more than one many-to-many path and answers 300 (PGRST201).
 */
export const GROUP_GUIDES_EMBED = 'group_guides(guide:guides(id, first_name, last_name))';

/**
 * The lead guide of a trip. The FK hint names trips.lead_guide_id, so a second relation from
 * trips to guides can never make the embed ambiguous.
 */
export const LEAD_GUIDE_EMBED =
  'lead_guide:guides!trips_lead_guide_id_fkey(id, first_name, last_name)';

/** One row of GROUP_GUIDES_EMBED; the guide is null when RLS hides it. */
export interface GroupGuideLink {
  guide: GroupGuide | null;
}

/** The guides out of the rows of GROUP_GUIDES_EMBED. */
export function guidesFromLinks(links: GroupGuideLink[] | null | undefined): GroupGuide[] {
  return (links ?? []).map((link) => link.guide).filter((guide) => guide !== null);
}

// Card #703: the Dutch default comes from the catalog; screens pass their own language's label.
export const NO_GROUP_GUIDE_LABEL = dutchText('trips.groupDetail')('noGuide');

/** "Voornaam Achternaam" of one guide. */
export function formatGuideName(guide: Pick<GroupGuide, 'first_name' | 'last_name'>): string {
  return `${guide.first_name ?? ''} ${guide.last_name ?? ''}`.trim();
}

/** Every guide of a group, comma-separated; the empty label when there are none. */
export function formatGroupGuideNames(
  guides: GroupGuide[] | null | undefined,
  emptyLabel: string = NO_GROUP_GUIDE_LABEL,
  locale: EnabledLocale = 'nl',
): string {
  const names = (guides ?? []).map(formatGuideName).filter((name) => name.length > 0);
  return names.length > 0 ? joinNames(names, locale) : emptyLabel;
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

type GroupWithGuides = { guides?: GroupGuide[] | null };

interface GroupWithLinks {
  id: string;
  group_guides?: GroupGuideLink[] | null;
}

/** The groups of a trip, with the GROUP_GUIDES_EMBED rows turned into plain guides. */
export function toGroupsWithGuides(
  groups: GroupWithLinks[] | null | undefined,
): { id: string; guides: GroupGuide[] }[] {
  return (groups ?? []).map((group) => ({
    id: group.id,
    guides: guidesFromLinks(group.group_guides),
  }));
}

/**
 * The trips list "Begeleiders" cell: every distinct guide linked to any group of the trip, or
 * the lead guide when no group has one. One guide shows the full name, several show first names
 * to save space. Null when the trip has neither.
 */
export function formatTripGuideNames(
  groups: GroupWithGuides[] | null | undefined,
  leadGuide?: GroupGuide | null,
): string | null {
  const guidesById = new Map<string, GroupGuide>();
  for (const group of groups ?? []) {
    for (const guide of group.guides ?? []) {
      guidesById.set(guide.id, guide);
    }
  }
  const guides = [...guidesById.values()];
  if (guides.length === 0) {
    return leadGuide ? formatGuideName(leadGuide) : null;
  }
  if (guides.length === 1) {
    return formatGuideName(guides[0]);
  }
  return guides
    .map((guide) => guide.first_name?.trim() ?? '')
    .filter(Boolean)
    .join(', ');
}
