export interface ExtraItem {
  id?: string;
  code?: string;
  name?: string;
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
  image_url?: string | null;
  is_active?: boolean;
  price_per_person?: number;
  unit_price?: number;
  price_type?: 'per_person' | 'per_booking';
  [key: string]: unknown;
}

export interface RoomTypeItem {
  id: string;
  room_type?: string;
  price_per_person?: number;
  is_bookable?: boolean;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
  [key: string]: unknown;
}

export interface UniqueExtra {
  extra: ExtraItem;
  originalIndex: number;
}

export function buildUniqueExtrasMap(extras: ExtraItem[]): UniqueExtra[] {
  const activeExtras = extras.filter((extra) => extra.is_active !== false);
  const seen = new Map<string, UniqueExtra>();

  activeExtras.forEach((extra, idx) => {
    const identifier = extra.code || extra.id || extra.name || `unnamed-${idx}`;
    if (!seen.has(identifier)) {
      seen.set(identifier, { extra, originalIndex: idx });
    }
  });

  return Array.from(seen.values());
}

export function findExtraByKey(key: string, extras: ExtraItem[]): ExtraItem | null {
  const match = key.match(/^extra-(\d+)-/);
  if (!match) {
    return null;
  }
  const index = parseInt(match[1]);
  const uniqueExtras = buildUniqueExtrasMap(extras);
  const found = uniqueExtras.find(({ originalIndex }) => originalIndex === index);
  return found?.extra ?? null;
}

export function calculateExtraPrice(extra: ExtraItem, count: number): number {
  const price = extra.price_per_person || extra.unit_price || 0;
  const priceType = extra.price_type || 'per_person';

  if (priceType === 'per_booking') {
    return count > 0 ? price : 0;
  }
  return count * price;
}

export function calculateRoomsTotal(
  selectedRooms: Record<string, number>,
  roomtypes: RoomTypeItem[],
): number {
  return Object.entries(selectedRooms).reduce((acc, [id, count]) => {
    const room = roomtypes.find((rt) => rt.id === id);
    return acc + count * (room?.price_per_person || 0);
  }, 0);
}

export function calculateExtrasTotal(
  selectedExtras: Record<string, number>,
  extras: ExtraItem[],
): number {
  const uniqueExtras = buildUniqueExtrasMap(extras);
  return Object.entries(selectedExtras).reduce((acc, [key, count]) => {
    const match = key.match(/^extra-(\d+)-/);
    if (!match) {
      return acc;
    }
    const index = parseInt(match[1]);
    const found = uniqueExtras.find(({ originalIndex }) => originalIndex === index);
    if (!found) {
      return acc;
    }
    return acc + calculateExtraPrice(found.extra, count);
  }, 0);
}

interface BookingPriceParams {
  selectedRooms: Record<string, number>;
  selectedExtras: Record<string, number>;
  roomtypes: RoomTypeItem[];
  extras: ExtraItem[];
}

export function calculateBookingPrices(params: BookingPriceParams): {
  subTotal: number;
  discount: number;
  total: number;
} {
  const { selectedRooms, selectedExtras, roomtypes, extras } = params;
  const subTotal =
    calculateRoomsTotal(selectedRooms, roomtypes) + calculateExtrasTotal(selectedExtras, extras);
  const discount = 0;
  const total = subTotal - discount;
  return { subTotal, discount, total };
}
