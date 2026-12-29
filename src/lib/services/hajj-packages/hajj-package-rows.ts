import type { HajjRoomType } from './hajj-package-types';

// Card #765: `hajj_packages` rows as PostgREST returns them, and what a write sends.

export interface HajjPackageTripRow {
  id: string;
  trip_name: string;
  start_date: string;
  end_date: string;
}

export interface HajjPackagePayload {
  name: string;
  nusuk_package_name: string | null;
  category: string | null;
  room_types: HajjRoomType[];
  trip_id: string | null;
  sort_order: number;
}

export interface HajjPackageRow extends HajjPackagePayload {
  id: string;
  is_active: boolean;
  trips: HajjPackageTripRow | null;
  hajj_registrations?: Array<{ count: number }>;
}
