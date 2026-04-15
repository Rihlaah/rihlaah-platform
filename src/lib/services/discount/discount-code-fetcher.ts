import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { canAccessOrganisation, getAuthenticatedOrganizer } from './organizer-auth';

import type { GetDiscountCodesResult } from '@/lib/actions/organizer/discount-code-types';
import type { DiscountCodeWithTrips } from '@/lib/types';

interface TripRelation {
  trip_id: string;
  trips: { id: string; reisnaam: string; startdatum: string; einddatum: string } | null;
}

interface DiscountCodeRow {
  discount_code_trips: TripRelation[];
  [key: string]: unknown;
}

function transformDiscountCodes(codes: DiscountCodeRow[]): DiscountCodeWithTrips[] {
  return codes.map((code) => {
    const tripRelations = code.discount_code_trips || [];
    const trips = tripRelations
      .map((relation) => relation.trips)
      .filter((trip): trip is NonNullable<typeof trip> => trip !== null);

    return { ...code, trips } as unknown as DiscountCodeWithTrips;
  });
}

async function fetchDiscountCodesFromDb(organisatieId: string): Promise<GetDiscountCodesResult> {
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .select(`*, discount_code_trips (trip_id, trips (id, reisnaam, startdatum, einddatum))`)
    .eq('organisatie_id', organisatieId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[getDiscountCodes] Error fetching codes:', error);
    return { success: false, error: `Database error: ${error.message}` };
  }

  return { success: true, data: transformDiscountCodes(data as unknown as DiscountCodeRow[]) };
}

export async function getDiscountCodes(organisatieId: string): Promise<GetDiscountCodesResult> {
  try {
    const organizer = await getAuthenticatedOrganizer();
    if (!organizer) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    if (!canAccessOrganisation(organizer, organisatieId)) {
      return {
        success: false,
        error: 'Je kunt alleen kortingscodes van je eigen organisatie bekijken',
      };
    }

    return fetchDiscountCodesFromDb(organisatieId);
  } catch (error: unknown) {
    console.error('[getDiscountCodes] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, error: message };
  }
}
