// Booking Module - Type Definitions
// All types for the booking module

// =====================================================
// Booking Status Types
// =====================================================

export type BookingStatus = "pending" | "confirmed" | "cancelled";

export type PaymentStatus =
  | "unpaid"
  | "awaiting_payment"
  | "deposit_paid"
  | "paid"
  | "failed";

// =====================================================
// Booking Number
// =====================================================

export type BookingNumber = string;

// =====================================================
// Token System
// =====================================================

export type BookingCompletionToken = string;

// =====================================================
// Room Selection
// =====================================================

export interface BookingRoomSelectionItem {
  room_type_count_id: string;
  room_type_label: string;
  quantity: number;
  occupancy: number;
}

export type BookingRoomSelection = BookingRoomSelectionItem[];

// =====================================================
// Extras Configuration & Selection
// =====================================================

export type ExtraPriceType = "per_person" | "per_booking";

export interface ExtraConfigItem {
  code: string;
  name: string;
  description?: string;
  price_type: ExtraPriceType;
  unit_price: number;
  max_quantity?: number | null;
  is_default_selected?: boolean;
  is_active: boolean;
}

export interface BookingExtraSelectionItem {
  extra_code: string;
  name: string;
  unit_price: number;
  price_type: ExtraPriceType;
  quantity: number;
  total_price: number;
}

export type BookingExtraSelection = BookingExtraSelectionItem[];

// =====================================================
// Application Fee
// =====================================================

export interface ApplicationFeeCalculationInput {
  totalAmount: number;
  applicationFeePercentage: number | null;
}

// =====================================================
// Gender Types
// =====================================================

export type BookingGender = "man" | "vrouw";

// =====================================================
// Email Types
// =====================================================

export type BookingEmailType =
  | "booking_confirmation"
  | "booking_afterfill_invite"
  | "booking_payment_failed";

// =====================================================
// Checkout Types
// =====================================================

export type CheckoutStatus = "initiated" | "paid" | "failed";

export interface StripeCheckoutResult {
  checkoutUrl: string;
}

// =====================================================
// Price Calculation Types
// =====================================================

export interface PriceCalculationBreakdownRoom {
  room_type_count_id: string;
  room_type_label: string;
  quantity: number;
  unit_price_per_person: number;
  total_price: number;
}

export interface PriceCalculationBreakdownExtra {
  extra_code: string;
  name: string;
  quantity: number;
  unit_price: number;
  price_type: ExtraPriceType;
  total_price: number;
}

export interface PriceCalculationResponse {
  ok: boolean;
  roomsAmount: number;
  extrasAmount: number;
  totalAmount: number;
  depositAmount: number | null;
  currency: "EUR";
  breakdown: {
    rooms: PriceCalculationBreakdownRoom[];
    extras: PriceCalculationBreakdownExtra[];
  };
  metadata: {
    pilgrimsCount: number;
    timestamp: string; // ISO string
  };
}

