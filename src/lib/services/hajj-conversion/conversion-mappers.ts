import type {
  HajjConversionMissingRpc,
  HajjConversionTrip,
  HajjConversionTripRpc,
  HajjMissingDetail,
} from './conversion-types';
import type { HajjActionPerson } from '@/lib/repositories/hajj-dashboard-action-repository';

// Card #772: the database's JSON of a conversion as the organiser API answers it.

export function personName(first: string | null | undefined, last: string | null | undefined) {
  return `${first ?? ''} ${last ?? ''}`.trim();
}

export function toConversionTrip(trip: HajjConversionTripRpc): HajjConversionTrip {
  return { id: trip.id, name: trip.name, startDate: trip.start_date, endDate: trip.end_date };
}

const PASSPORT_NOT_VALID = 'PASSPORT_NOT_VALID';

function ownerOf({ code, sort_order }: HajjConversionMissingRpc, person?: HajjActionPerson) {
  if (!person) {
    return { personName: null, sortOrder: sort_order ?? null, expiryDate: null };
  }
  return {
    personName: personName(person.first_name, person.last_name) || null,
    sortOrder: sort_order ?? person.sort_order,
    expiryDate: code === PASSPORT_NOT_VALID ? person.passport_expiry_date : null,
  };
}

/** Names the traveller of each missing thing. */
export function toMissingDetails(
  missing: HajjConversionMissingRpc[],
  persons: HajjActionPerson[],
): HajjMissingDetail[] {
  const byId = new Map(persons.map((person) => [person.id, person]));
  return missing.map((item) => ({
    code: item.code,
    field: item.field ?? null,
    personId: item.person_id ?? null,
    ...ownerOf(item, byId.get(item.person_id ?? '')),
  }));
}
