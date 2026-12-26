import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { CreateBookingInput } from '@/lib/validations';

export type CreateBookingParams = CreateBookingInput;

export interface TransformedMainBooker {
  first_name: string;
  last_name: string;
  birthdate: string | null;
  gender: string;
  email: string;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
}

export interface RoomTypeCount {
  id: string;
  room_type: string;
  price_per_person: number;
  is_bookable: boolean;
  count: number;
  price_label: string;
  /** Card #802: the hotel of the row; an upgrade hotel's rooms cannot be booked. */
  trip_accommodations?: { upgrade_of_id?: string | null } | null;
}

export interface EnrichedRoomSelection {
  room_type_count_id: string;
  room_type: string;
  room_type_label: string | undefined;
  quantity: number;
  occupancy: number;
  unit_price_per_person: number;
}

export interface ExtraConfig {
  code: string;
  name: string;
  description: string;
  price_type: string;
  unit_price: number;
  max_quantity: number;
  is_default_selected: boolean;
  is_active: boolean;
  /** Card #795: null = unlimited. */
  max_per_person: 1 | null;
  /** Card #802: set on a hotel upgrade, the hotel it books. */
  upgrade_hotel_id?: string;
}

export interface EnrichedExtraSelection {
  extra_code: string | undefined;
  name: string;
  unit_price: number;
  price_type: string;
  quantity: number;
  total_price: number;
  /** Card #795: snapshot of the maximum at booking time. */
  max_per_person: 1 | null;
}

export interface BookingCreateResult {
  success: true;
  booking: {
    id: string;
    booking_number: string;
    created_at: string;
    payment_status: string;
    booking_status: string;
    version: number;
  };
}

export interface SaveDraftParams {
  token: string;
  pilgrims: Record<string, unknown>[];
}

export interface SaveDraftResult {
  ok: true;
  booking_id: string;
  pilgrims_updated: number;
  message: string;
}

export interface UploadDraftParams {
  token: string;
  bookingPilgrimId: string;
  file: File;
}

export interface UploadDraftResult {
  success: true;
  url: string;
  fileName: string;
  filePath: string;
}

export interface CheckoutParams {
  bookingId: string;
  paymentMethod: string | undefined;
  baseUrl: string;
  // The booking host the customer is browsing on (from bookingHostFromHeaders),
  // or null when the booking runs on the app host — then baseUrl is used as-is.
  bookingHost: string | null;
  // Card #807: the booking host of the Host header, for when bookingHost (from Origin) is the
  // custom domain of another organization.
  fallbackBookingHost?: string | null;
  // The language of the request (card #703); the hosted Mollie checkout follows it.
  language?: EnabledLocale;
  // Card #756: an already validated return base of a client website (site
  // API). When set it wins over bookingHost and baseUrl; when absent the
  // return base is chosen exactly as before.
  returnBaseUrl?: string;
}

export interface CheckoutResult {
  url: string | null;
  session_id: string;
}

export interface PilgrimCompletionData {
  booking_pilgrim_id: string;
  first_name: string;
  last_name: string;
  email?: string;
  auth_user_id?: string | null;
  medical_conditions?: string[] | string | null;
  wheelchair_usage?: boolean;
  preferred_roomtype?: string;
  assignedRoom?: string;
  // True when this pilgrim is a dependent that reuses the main booker's
  // account (baby / child / relative without their own login). The RPC
  // ignores this field; enrichment uses it to inherit the main booker's
  // auth_user_id without creating an auth account or a users row.
  use_main_booker_data?: boolean;
  [key: string]: unknown;
}

export interface ProcessCompletionParams {
  token: string;
  pilgrims: PilgrimCompletionData[];
  /** Booking version the form was loaded with; absent = read at submit (old clients). */
  expectedVersion?: number | null;
}

export interface ProcessCompletionResult {
  ok: true;
  message: string;
  booking_id: string;
  booking_number: string;
  pilgrims_processed: number;
  version: number;
}

export interface BookingEmailResult {
  success: boolean;
  message: string;
  error?: string;
}

export interface BookingPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
}
