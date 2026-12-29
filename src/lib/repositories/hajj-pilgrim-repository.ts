import { supabase } from '@/lib/supabase/client';

// Card #764: what the pilgrim page shows of a Hajj registration. A pilgrim who came from one has no
// booking; the registration stands on their place on the trip. Browser client: RLS decides.

export interface HajjPilgrimRegistration {
  id: string;
  registrationNumber: string;
  createdAt: string;
  trip: { id: string; name: string } | null;
}

export interface HajjFellowTraveller {
  id: string;
  first_name: string;
  last_name: string;
  relatie: string;
  reis: string;
  trip_id: string;
  relationship_id: string | undefined;
}

interface PlaceRow {
  hajj_registration_id: string;
  trip: { id: string; trip_name: string } | null;
  registration: { id: string; registration_number: string; created_at: string } | null;
}

interface FellowRow {
  trip_id: string;
  pilgrim: { id: string; first_name: string | null; last_name: string | null } | null;
  trip: { trip_name: string } | null;
}

interface RelationshipRow {
  id: string;
  related_pilgrim_id: string;
  trip_id: string;
  relationship_type: string;
}

/** Shown when no relation is stored, as for travellers of one booking who have none. */
const FELLOW_TRAVELLER = 'Medereiziger';

function rowsOf<Row>(result: { data: unknown; error: { message: string } | null }): Row[] {
  if (result.error) {
    throw new Error(`Database error: ${result.error.message}`);
  }
  return (result.data ?? []) as Row[];
}

async function fetchPlaces(pilgrimId: string): Promise<PlaceRow[]> {
  return rowsOf<PlaceRow>(
    await supabase
      .from('trip_pilgrims')
      .select(
        `hajj_registration_id, trip:trips(id, trip_name),
        registration:hajj_registrations(id, registration_number, created_at)`,
      )
      .eq('pilgrim_id', pilgrimId)
      .not('hajj_registration_id', 'is', null),
  );
}

/** The registrations this pilgrim was put on a trip from, newest first. */
export async function fetchHajjRegistrationsOfPilgrim(
  pilgrimId: string,
): Promise<HajjPilgrimRegistration[]> {
  return (await fetchPlaces(pilgrimId))
    .flatMap(({ registration, trip }) =>
      registration
        ? [
            {
              id: registration.id,
              registrationNumber: registration.registration_number,
              createdAt: registration.created_at,
              trip: trip && { id: trip.id, name: trip.trip_name },
            },
          ]
        : [],
    )
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

async function fetchRelationships(pilgrimId: string, tripIds: string[]) {
  const rows = rowsOf<RelationshipRow>(
    await supabase
      .from('pilgrim_relationships')
      .select('id, related_pilgrim_id, trip_id, relationship_type')
      .eq('pilgrim_id', pilgrimId)
      .in('trip_id', tripIds),
  );
  return new Map(rows.map((row) => [`${row.related_pilgrim_id}-${row.trip_id}`, row]));
}

/** The others who came from the same registration, with how they relate to this pilgrim. */
export async function fetchHajjFellowTravellers(pilgrimId: string): Promise<HajjFellowTraveller[]> {
  const registrationIds = (await fetchPlaces(pilgrimId)).map((row) => row.hajj_registration_id);
  if (!registrationIds.length) {
    return [];
  }
  const fellows = rowsOf<FellowRow>(
    await supabase
      .from('trip_pilgrims')
      .select('trip_id, pilgrim:pilgrims(id, first_name, last_name), trip:trips(trip_name)')
      .in('hajj_registration_id', registrationIds)
      .neq('pilgrim_id', pilgrimId),
  );
  const relationships = await fetchRelationships(pilgrimId, [
    ...new Set(fellows.map(({ trip_id }) => trip_id)),
  ]);
  return fellows.flatMap(({ pilgrim, trip, trip_id }) => {
    if (!pilgrim) {
      return [];
    }
    const stored = relationships.get(`${pilgrim.id}-${trip_id}`);
    return [
      {
        id: pilgrim.id,
        first_name: pilgrim.first_name ?? '-',
        last_name: pilgrim.last_name ?? '-',
        relatie: stored?.relationship_type ?? FELLOW_TRAVELLER,
        reis: trip?.trip_name ?? '-',
        trip_id,
        relationship_id: stored?.id,
      },
    ];
  });
}
