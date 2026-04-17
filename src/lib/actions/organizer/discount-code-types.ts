import type { DiscountCode, DiscountCodeWithTrips } from '@/lib/types';

export interface GetDiscountCodesResult {
  success: boolean;
  data?: DiscountCodeWithTrips[];
  error?: string;
}

export interface UpsertDiscountCodeResult {
  success: boolean;
  data?: DiscountCode;
  error?: string;
}

export interface DeleteDiscountCodeResult {
  success: boolean;
  error?: string;
}

export interface BookingWithMainBooker {
  id: string;
  booking_number: string;
  total_amount: number;
  booking_status: string;
  payment_status: string;
  created_at: string;
  main_booker: {
    first_name: string | null;
    last_name: string | null;
  } | null;
}

export interface GetBookingsByDiscountCodeResult {
  success: boolean;
  data?: BookingWithMainBooker[];
  error?: string;
}
