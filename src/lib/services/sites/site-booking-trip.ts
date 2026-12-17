import 'server-only';

import {
  findTripBySlug,
  findTripRoomTypeIds,
  type SiteTripRow,
} from '@/lib/repositories/sites/site-trip-repository';
import { siteTripSlugSchema } from '@/lib/validations/sites-v1.schema';

// Card #756: ids a site sends are only usable inside the key's organization.
// The trip is matched by its exact slug within the organization; every room
// of a selection must belong to that trip's accommodations (booking create
// itself only checks the trip, so this check lives in the site layer).

/** The organization's trip with exactly this slug (any booking state), or null. */
export async function findSiteTrip(input: {
  organizationId: string;
  slug: string;
}): Promise<SiteTripRow | null> {
  const slug = siteTripSlugSchema.safeParse(input.slug);
  return slug.success
    ? findTripBySlug({ organizationId: input.organizationId, slug: slug.data })
    : null;
}

export async function areRoomsOfTrip(
  tripId: string,
  roomSelection: { room_type_count_id: string }[],
): Promise<boolean> {
  const tripRoomIds = await findTripRoomTypeIds(tripId);
  return roomSelection.every((room) => tripRoomIds.has(room.room_type_count_id));
}
