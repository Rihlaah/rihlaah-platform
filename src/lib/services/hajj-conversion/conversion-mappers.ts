import type {
  HajjConversionMissingRpc,
  HajjConversionTrip,
  HajjConversionTripRpc,
  HajjMissingDetail,
} from './conversion-types';

// Card #772: the database's JSON of a conversion as the organiser API answers it.

export function personName(first: string | null | undefined, last: string | null | undefined) {
  return `${first ?? ''} ${last ?? ''}`.trim();
}

export function toConversionTrip(trip: HajjConversionTripRpc): HajjConversionTrip {
  return { id: trip.id, name: trip.name, startDate: trip.start_date, endDate: trip.end_date };
}

/** `names` maps a person id to the name of that traveller. */
export function toMissingDetails(
  missing: HajjConversionMissingRpc[],
  names: ReadonlyMap<string, string>,
): HajjMissingDetail[] {
  return missing.map((item) => ({
    code: item.code,
    field: item.field ?? null,
    personId: item.person_id ?? null,
    personName: names.get(item.person_id ?? '') ?? null,
  }));
}
