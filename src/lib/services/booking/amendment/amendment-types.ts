import type { AmendmentDiscountAction, AmendmentRequest } from './amendment-request.schema';
import type { DiscountSnapshot } from './discount-snapshot';
import type { UpgradeInfo } from '@/lib/booking-amendment/upgrade-rules';
import type { PersonTypeConfig } from '@/lib/types/person-type';

/** `booking` = the price stored at booking time, `current` = today's trip price. */
export type PriceSource = 'booking' | 'current';

export interface RoomSelectionLine {
  room_type_count_id: string;
  room_type: string;
  room_type_label: string;
  quantity: number;
  occupancy: number;
  unit_price_per_person: number;
}

export interface ExtrasSelectionLine {
  extra_code: string;
  name: string;
  unit_price: number;
  price_type: string;
  quantity: number;
  total_price: number;
  /** Card #795: recorded at booking time; absent on older bookings. */
  max_per_person?: number | null;
  /** Card #804: on a hotel upgrade line. */
  category?: string;
  trip_accommodation_id?: string;
}

export interface BookingPersonRow {
  id: string;
  type: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  person_type_label: string | null;
  preferred_roomtype: string | null;
  pilgrim_id: string | null;
}

/** A `booking_pilgrim_extras` row; `unit_price` null = the extras_selection price (B16). */
export interface PersonExtraRow {
  booking_pilgrim_id: string;
  extra_code: string;
  quantity: number;
  unit_price: number | null;
}

export interface TripSummary {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  status: string | null;
}

export interface RoomTypeOffer {
  id: string;
  room_type: string;
  price_per_person: number;
}

export interface ExtraOffer {
  code: string;
  name: string;
  price_type: string;
  unit_price: number;
  /** Card #795: 1, or null = unlimited. */
  max_per_person?: number | null;
  /** Card #804: set on a hotel upgrade. */
  upgrade?: UpgradeInfo;
}

/** The current prices and configuration of one trip. */
export interface TripOffer {
  trip: TripSummary;
  roomTypes: RoomTypeOffer[];
  extras: ExtraOffer[];
  personTypes: PersonTypeConfig[];
  /** Card #804 */
  hasUpgradeHotel?: boolean;
}

/** The booking as it is now, read from the database (step 1 of the pricer). */
export interface AmendmentBooking {
  id: string;
  organizationId: string;
  tripId: string;
  version: number;
  totalAmount: number;
  depositAmount: number | null;
  discountAmount: number;
  discountCode: string | null;
  discountSnapshot: DiscountSnapshot | null;
  amendmentFeesAmount: number;
  roomSelection: RoomSelectionLine[];
  extrasSelection: ExtrasSelectionLine[];
  /** person_types_snapshot resolved (current trip config for legacy bookings). */
  personTypes: PersonTypeConfig[];
  persons: BookingPersonRow[];
  personExtras: PersonExtraRow[];
  /** pilgrim ids with a room assignment on the booking's current trip. */
  assignedPilgrimIds: string[];
  /** Card #804: read on a trip with a hotel upgrade only. */
  assignedHotels?: Map<string, string[]>;
}

export interface AmendmentChanges {
  request: AmendmentRequest;
  currentTrip: TripOffer;
  /** The new trip's offer when the request moves the booking, else null. */
  targetTrip: TripOffer | null;
  /** Whether the booking's current code also applies to the target trip. */
  discountAppliesToTargetTrip: boolean;
}

export interface PersonRoom {
  roomTypeCountId: string;
  roomTypeLabel: string;
  roomType: string;
  unitPrice: number;
  source: PriceSource;
}

/** One person of the booking before or after the change. */
export interface AmendmentPerson {
  /** booking_pilgrim_id, or `new:<client_ref>` for an added person. */
  key: string;
  bookingPilgrimId: string | null;
  clientRef: string | null;
  name: string;
  email: string | null;
  pilgrimId: string | null;
  personTypeName: string;
  /** Price rules come from the booking snapshot (true) or the current config. */
  bookingPersonTypes: boolean;
  roomPlaces: number;
  oldRoom: PersonRoom | null;
  room: PersonRoom | null;
}

export interface PriceChunk {
  quantity: number;
  unitPrice: number;
  source: PriceSource;
}

/** Quantity of one extra held by one person, or by the booking (`ownerKey` null). */
export interface ExtraHolding {
  ownerKey: string | null;
  extraCode: string;
  name: string;
  priceType: string;
  /** Card #795: absent on a booking without a recorded maximum. */
  maxPerPerson?: number | null;
  chunks: PriceChunk[];
}

export interface AmendmentIssue {
  code: string;
  persons?: string[];
  person?: string;
  extras?: Array<{ name: string; quantity: number }> | string[];
  /** Card #804 */
  city?: string;
}

export interface AmendmentLine {
  label: string;
  old: number | null;
  new: number | null;
  price_source: PriceSource;
}

export interface RoomTypeSuggestion {
  booking_pilgrim_id: string;
  room_type_count_id: string | null;
}

export interface AmendmentAmounts {
  roomsAmount: number;
  personsAmount: number;
  personsDiscountAmount: number;
  extrasAmount: number;
  /** rooms + persons + extras − persons discount: the base of the promo discount. */
  grossAmount: number;
}

export interface AmendmentDiscount {
  action: AmendmentDiscountAction;
  code: string | null;
  oldAmount: number;
  amount: number;
  /** apply/replace waits for fn_apply_discount_code (see settleDiscountDecision). */
  pending: boolean;
}

export interface AmendmentPricing {
  bookingId: string;
  expectedVersion: number;
  request: AmendmentRequest;
  oldTrip: TripSummary;
  newTrip: TripSummary | null;
  persons: AmendmentPerson[];
  removedPersons: AmendmentPerson[];
  /** Key (booking_pilgrim_id or `new:<client_ref>`) of the main booker after the change. */
  mainBookerKey: string | null;
  roomSelection: RoomSelectionLine[];
  extrasSelection: ExtrasSelectionLine[];
  travelersSelection: Record<string, number>;
  /** Extras per person / booking before and after the change. */
  oldExtraHoldings: ExtraHolding[];
  extraHoldings: ExtraHolding[];
  amounts: AmendmentAmounts;
  pax: number;
  discount: AmendmentDiscount;
  existingFeesAmount: number;
  oldTotal: number;
  depositAmount: number | null;
  lines: AmendmentLine[];
  roomTypeSuggestions: RoomTypeSuggestion[];
  warnings: AmendmentIssue[];
  errors: AmendmentIssue[];
}
