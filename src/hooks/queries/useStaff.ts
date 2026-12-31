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

import type { StaffRole } from '@/lib/types/staff';

/** Card #869: one row of the "Medewerkers" page; `id` is a guides.id or a pilgrims.id. */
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

/** The guides and the staff pilgrims of one organization. */
export function useStaff(organizationId: string | undefined) {
  const guides = useGuides(organizationId);
  const pilgrims = useStaffPilgrims(organizationId);
  const guideRows = (guides.data ?? []).map((guide): StaffListRow => ({
    ...guide,
    staff_role: 'guide',
  }));

  return {
    data: [...guideRows, ...(pilgrims.data ?? [])],
    isPending: guides.isPending || pilgrims.isPending,
    error: guides.error ?? pilgrims.error,
  };
}
