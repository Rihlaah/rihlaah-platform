import { dutchText } from '@/lib/i18n/dutch-text';
import { calculateBookingPrice } from '@/lib/services/booking/pricing';

import type { Translate } from '@/lib/i18n/translate';
import type {
  ExtraLineInput,
  RoomLineInput,
} from '@/lib/services/booking/pricing/booking-price-calculator';
import type { PersonTypeConfig, PriceRule } from '@/lib/types/person-type';

const dutchPriceRuleText = dutchText('public.booking.priceRule');

export interface ExtraItem {
  id?: string;
  code?: string;
  name?: string;
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
  image_url?: string | null;
  is_active?: boolean;
  category?: string | null;
  max_per_person?: number | null;
  /** Card #811: the standard hotel of the stay an upgrade extra belongs to. */
  upgrade_stay_id?: string | null;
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

/**
 * One-liner describing a person type's price rule, or null when the type is
 * priced by its room place (`none`). The caller supplies the number formatter
 * so each template keeps its own number style; the words are Dutch unless the
 * caller passes the `public.booking.priceRule` translator (card #703).
 */
export function priceRuleLabel(
  rule: PriceRule,
  formatAmount: (amount: number) => string,
  translate: Translate = dutchPriceRuleText,
): string | null {
  if (rule.kind === 'fixed' || rule.kind === 'discount') {
    return translate(rule.kind, { amount: formatAmount(rule.amount) });
  }
  return null;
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

/** Card #795: the lookup the extra limits use to find the extra of a selection key. */
export function extraLookup(extras: ExtraItem[]) {
  return (key: string): ExtraItem | null => findExtraByKey(key, extras);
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

/** One priced room line per selected room type (`quantity` = booked places). */
export function buildRoomLines(
  selectedRooms: Record<string, number>,
  roomtypes: RoomTypeItem[],
): RoomLineInput[] {
  return Object.entries(selectedRooms).map(([id, quantity]) => ({
    quantity,
    pricePerPerson: roomtypes.find((roomType) => roomType.id === id)?.price_per_person || 0,
  }));
}

/** One priced extra line per selected `extra-<index>-<code>` key. */
export function buildExtraLines(
  selectedExtras: Record<string, number>,
  extras: ExtraItem[],
): ExtraLineInput[] {
  return Object.entries(selectedExtras)
    .map(([key, quantity]) => {
      const extra = findExtraByKey(key, extras);
      if (!extra) {
        return null;
      }
      return {
        quantity,
        unitPrice: extra.price_per_person || extra.unit_price || 0,
        priceType: extra.price_type || 'per_person',
      };
    })
    .filter((line): line is ExtraLineInput => line !== null);
}

interface BookingPriceParams {
  selectedRooms: Record<string, number>;
  selectedExtras: Record<string, number>;
  roomtypes: RoomTypeItem[];
  extras: ExtraItem[];
  travelers?: Record<string, number>;
  personTypes?: PersonTypeConfig[];
}

export interface BookingPrices {
  subTotal: number;
  discount: number;
  total: number;
  roomsAmount: number;
  extrasAmount: number;
  personsAmount: number;
  personsDiscountAmount: number;
}

/**
 * Client-side adapter over the shared pricing engine: maps the booking
 * page's selection maps onto engine line inputs.
 *
 * `subTotal` is gross of person-type discounts (rooms + fixed person
 * charges + extras) so the "Subtotaal" row never carries a hidden
 * deduction; `discount` is the person-type discount total, meant to be
 * combined with any promo-code discount into the "Korting" row a caller
 * already renders. The promo discount itself stays out of this adapter — a
 * discount code is validated and applied server-side — so `discount` here
 * is `personsDiscountAmount` only. `total` is unchanged:
 * `subTotal - discount` still equals the engine's `totalAmount`.
 */
export function calculateBookingPrices(params: BookingPriceParams): BookingPrices {
  const priced = calculateBookingPrice({
    roomLines: buildRoomLines(params.selectedRooms, params.roomtypes),
    extraLines: buildExtraLines(params.selectedExtras, params.extras),
    travelers: params.travelers ?? {},
    personTypes: params.personTypes ?? [],
    depositEnabled: false,
    depositPercentage: 0,
  });
  const subTotal = priced.roomsAmount + priced.personsAmount + priced.extrasAmount;
  return {
    subTotal,
    discount: priced.personsDiscountAmount,
    total: priced.totalAmount,
    roomsAmount: priced.roomsAmount,
    extrasAmount: priced.extrasAmount,
    personsAmount: priced.personsAmount,
    personsDiscountAmount: priced.personsDiscountAmount,
  };
}
