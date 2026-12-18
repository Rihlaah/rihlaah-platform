import { resolveRoomTypeDescriptions } from './room-type-description-resolver';
import { resolveRoomTypeImageUrl } from './room-type-image-resolver';

// The public booking page offers one entry per room type name (moved out of
// PublicBookingPage.tsx unchanged, card #756, so the site API offers the same
// entries). The entry's id is the first room_type_counts row of that name;
// the booking request sends it as room_type_count_id.

export interface RoomTypeConfig {
  name?: string;
  room_type?: string;
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
}

export interface RoomTypeRecord {
  id: string;
  room_type: string;
  price_per_person: number;
  is_bookable: boolean;
  accommodation_id: string;
  places?: number | null;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
}

export interface GroupedRoomType {
  id: string;
  room_type: string;
  price_per_person: number;
  is_bookable: boolean;
  places: number;
  description_1: string | null;
  description_2: string | null;
  description_3: string | null;
  image_url: string | null;
  [key: string]: unknown;
}

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MS_PER_DAY = 1000 * SECONDS_PER_MINUTE * MINUTES_PER_HOUR * HOURS_PER_DAY;

export function calculateDurationDays(start_date: string, end_date: string): number {
  const startDate = new Date(start_date);
  const endDate = new Date(end_date);
  const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
  return Math.ceil(diffTime / MS_PER_DAY) + 1;
}

function findRoomTypeConfig(
  configs: RoomTypeConfig[] | null,
  roomTypeName: string,
): RoomTypeConfig | undefined {
  return configs?.find(
    (config) => config.name === roomTypeName || config.room_type === roomTypeName,
  );
}

function resolvePricePerPerson(roomTypes: RoomTypeRecord[]): number {
  const roomTypeWithPrice = roomTypes.find((roomType) => roomType.price_per_person != null);
  return roomTypeWithPrice?.price_per_person ?? roomTypes[0].price_per_person ?? 0;
}

// Capacity of one physical room of this type (`room_type_counts.places`).
// Rows written before the column existed fall back to a single place.
function resolvePlaces(roomTypes: RoomTypeRecord[]): number {
  const roomTypeWithPlaces = roomTypes.find((roomType) => roomType.places != null);
  return roomTypeWithPlaces?.places ?? 1;
}

function buildGroupedRoomType(
  roomTypeName: string,
  roomTypes: RoomTypeRecord[],
  resolved: { config: RoomTypeConfig | undefined; imageUrl: string | null },
): GroupedRoomType {
  const { config, imageUrl } = resolved;
  return {
    id: roomTypes[0].id,
    room_type: roomTypeName,
    price_per_person: resolvePricePerPerson(roomTypes),
    is_bookable: true,
    places: resolvePlaces(roomTypes),
    ...resolveRoomTypeDescriptions(roomTypes, config),
    image_url: imageUrl,
  };
}

export function groupRoomTypes(params: {
  roomTypesData: RoomTypeRecord[] | null;
  tripRoomtypesConfig: RoomTypeConfig[] | null;
  orgRoomtypesConfig: RoomTypeConfig[] | null;
  defaultRoomConfig: RoomTypeConfig[] | null;
}): GroupedRoomType[] {
  const { roomTypesData, tripRoomtypesConfig, orgRoomtypesConfig, defaultRoomConfig } = params;
  if (!roomTypesData) {
    return [];
  }

  const roomTypeMap = new Map<string, RoomTypeRecord[]>();
  for (const roomType of roomTypesData) {
    const key = roomType.room_type || '';
    if (!roomTypeMap.has(key)) {
      roomTypeMap.set(key, []);
    }
    roomTypeMap.get(key)!.push(roomType);
  }

  const groupedRoomTypes: GroupedRoomType[] = [];
  roomTypeMap.forEach((roomTypes, roomTypeName) => {
    const isAnyBookable = roomTypes.some((roomType) => roomType.is_bookable !== false);
    if (!isAnyBookable) {
      return;
    }

    const config =
      findRoomTypeConfig(tripRoomtypesConfig, roomTypeName) ||
      findRoomTypeConfig(orgRoomtypesConfig, roomTypeName) ||
      findRoomTypeConfig(defaultRoomConfig, roomTypeName);

    const imageUrl = resolveRoomTypeImageUrl(roomTypeName, [
      tripRoomtypesConfig,
      orgRoomtypesConfig,
      defaultRoomConfig,
    ]);

    groupedRoomTypes.push(buildGroupedRoomType(roomTypeName, roomTypes, { config, imageUrl }));
  });

  return groupedRoomTypes.sort((typeA, typeB) =>
    (typeA.room_type || '').toLowerCase().localeCompare((typeB.room_type || '').toLowerCase()),
  );
}
