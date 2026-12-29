import type { Trip } from './trip';

export type DiscountType = 'fixed' | 'percentage';
export type DiscountScope = 'total' | 'per_pax';

export interface DiscountCode {
  id: string;
  organization_id: string;
  code: string;
  value: number;
  discount_type: DiscountType;
  discount_scope: DiscountScope;
  applies_to_all_trips: boolean;
  min_booking_amount: number | null;
  max_uses: number | null;
  used_count: number;
  is_active: boolean;
  starts_at: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DiscountCodeTrip {
  id: string;
  discount_code_id: string;
  trip_id: string;
  created_at: string;
}

export interface DiscountCodeWithTrips extends DiscountCode {
  trips?: Trip[];
  total_discount_amount?: number;
}

export interface DiscountCodeFormData {
  code: string;
  value: number;
  discount_type: DiscountType;
  discount_scope: DiscountScope;
  applies_to_all_trips: boolean;
  is_active?: boolean;
  min_booking_amount?: number | null;
  max_uses?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
  trip_ids?: string[];
}

export interface Booking {
  id: string;
  booking_number: string;
  organization_id: string;
  trip_id: string;
  main_pilgrim_id?: string | null;
  pilgrims_count: number;
  total_amount: number;
  rooms_amount: number;
  extras_amount: number;
  persons_amount: number;
  persons_discount_amount: number;
  discount_code_id?: string | null;
  discount_amount?: number | null;
  room_selection: unknown;
  extras_selection?: unknown | null;
  payment_method: 'full' | 'deposit';
  booking_status: 'pending' | 'confirmed' | 'cancelled';
  payment_status:
    'unpaid' | 'awaiting_payment' | 'deposit_paid' | 'paid' | 'overpaid' | 'failed' | 'refunded';
  deposit_amount?: number | null;
  payment_provider?: string | null;
  travelers_selection?: unknown | null;
  person_types_snapshot: unknown | null;
  payment_reminder_sent: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface BookingWithDiscount extends Booking {
  discount_code?: DiscountCode | null;
}
