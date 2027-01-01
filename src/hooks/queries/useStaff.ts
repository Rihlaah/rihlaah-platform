'use client';

import { useQuery } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';

import {
  extractActiveGroupInfo,
  type GuideGroupRecord,
  type GuideListRow,
  useGuides,
} from './useGuides';
import { useMobileOrganizers } from './useMobileOrganizers';
import { useOrganizers } from './useOrganizations';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';
import type { Organizer } from '@/lib/types/organization';
import type { StaffRole } from '@/lib/types/staff';

/**
 * One row of the "Medewerkers" page (cards #869, #870). `id` is a guides.id or a pilgrims.id;
 * for the two organizer roles it is a users.id.
 */
export interface StaffListRow extends Omit<GuideListRow, 'group_id'> {
  staff_role: StaffRole;
}

interface StaffPilgrimRow extends Omit<StaffListRow, 'staff_role' | 'activeGroupInfo'> {
  group_pilgrims: { group: GuideGroupRecord | null }[] | null;
}

const STAFF_PILGRIMS_SELECT = `
  id,
  first_name,
  last_name,
  email,
  mobile,
  profile_photo_url,
  group_pilgrims(
    group:groups(
      group_name,
      trip_id,
      trip:trips(
        trip_name,
        status
      )
    )
  )
`;

function toStaffRow({ group_pilgrims: links, ...pilgrim }: StaffPilgrimRow): StaffListRow {
  const groups = (links ?? []).map((link) => link.group).filter((group) => group !== null);
  return { ...pilgrim, staff_role: 'pilgrim', activeGroupInfo: extractActiveGroupInfo(groups) };
}

async function fetchStaffPilgrims(organizationId: string): Promise<StaffListRow[]> {
  const { data, error } = await supabase
    .from('pilgrims')
    .select(STAFF_PILGRIMS_SELECT)
    .eq('organization_id', organizationId)
    .eq('is_staff', true);

  if (error) {
    throw error;
  }
  return ((data ?? []) as unknown as StaffPilgrimRow[]).map(toStaffRow);
}

function useStaffPilgrims(organizationId: string | undefined) {
  return useQuery({
    // Under pilgrims.root: every change of a pilgrim refreshes this list too.
    queryKey: queryKeys.pilgrims.list(organizationId ?? '', { staff: true }),
    queryFn: () => fetchStaffPilgrims(organizationId!),
    enabled: Boolean(organizationId),
    staleTime: staleTimes.standard,
  });
}

type AccountRow = Pick<StaffListRow, 'id' | 'first_name' | 'last_name' | 'email' | 'mobile'>;

// Organizers have no photo and are not linked to a group.
function toAccountRow(person: AccountRow, staffRole: StaffRole): StaffListRow {
  return { ...person, profile_photo_url: null, activeGroupInfo: null, staff_role: staffRole };
}

function organizerRow(organizer: Organizer): StaffListRow {
  const { id, first_name, last_name, email, mobile } = organizer;
  return toAccountRow({ id, first_name, last_name, email, mobile }, 'organizer');
}

function mobileOrganizerRow(person: MobileOrganizer): StaffListRow {
  const { id, firstName, lastName, email } = person;
  const row = { id, first_name: firstName, last_name: lastName, email, mobile: '' };
  return toAccountRow(row, 'mobile_organizer');
}

/** Everyone of one organization who works for it: guides, staff pilgrims and organizers. */
export function useStaff(organizationId: string | undefined) {
  const guides = useGuides(organizationId);
  const pilgrims = useStaffPilgrims(organizationId);
  const organizers = useOrganizers(organizationId ?? null);
  const mobileOrganizers = useMobileOrganizers(organizationId);
  const queries = [guides, pilgrims, organizers, mobileOrganizers];
  const guideRows = (guides.data ?? []).map((guide): StaffListRow => ({
    ...guide,
    staff_role: 'guide',
  }));

  return {
    data: [
      ...guideRows,
      ...(pilgrims.data ?? []),
      ...(organizers.data ?? []).map(organizerRow),
      ...(mobileOrganizers.data ?? []).map(mobileOrganizerRow),
    ],
    isPending: queries.some((query) => query.isPending),
    error: queries.find((query) => query.error)?.error ?? null,
  };
}
