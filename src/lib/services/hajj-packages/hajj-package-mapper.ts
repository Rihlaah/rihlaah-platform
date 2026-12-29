import type { HajjPackagePayload, HajjPackageRow, HajjPackageTripRow } from './hajj-package-rows';
import type { HajjPackage, HajjPackageTrip } from './hajj-package-types';
import type { HajjPackageInput } from '@/lib/validations/hajj-package.schema';

// Card #765: between the rows, the API and the form input.

export function toHajjPackageTrip(row: HajjPackageTripRow): HajjPackageTrip {
  return { id: row.id, name: row.trip_name, startDate: row.start_date, endDate: row.end_date };
}

export function toHajjPackage(row: HajjPackageRow): HajjPackage {
  return {
    id: row.id,
    name: row.name,
    nusukPackageName: row.nusuk_package_name,
    category: row.category,
    roomTypes: row.room_types,
    tripId: row.trip_id,
    trip: row.trips ? toHajjPackageTrip(row.trips) : null,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    registrationCount: row.hajj_registrations?.[0]?.count ?? 0,
  };
}

export function toPackagePayload(input: HajjPackageInput): HajjPackagePayload {
  return {
    name: input.name,
    nusuk_package_name: input.nusukPackageName,
    category: input.category,
    room_types: input.roomTypes,
    trip_id: input.tripId,
    sort_order: input.sortOrder,
  };
}
