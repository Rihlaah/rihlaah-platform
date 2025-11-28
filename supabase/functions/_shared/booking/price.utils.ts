// Booking Module - Price Calculation Utilities
// Server-side price calculation helpers

import type {
  BookingRoomSelection,
  BookingExtraSelection,
  ExtraConfigItem,
} from "./booking.types.ts";

// =====================================================
// Price Calculation Types
// =====================================================

/**
 * Extended room selection item with price information
 * (Price is added by public-config API before calculation)
 */
export interface RoomSelectionItemWithPrice {
  room_type_count_id: string;
  room_type_label: string;
  quantity: number;
  occupancy: number; // Metadata only, NOT used in price calculation
  unit_price_per_person: number; // Added by public-config API
}

export type RoomSelectionWithPrice = RoomSelectionItemWithPrice[];

/**
 * Input for calculatePrice function (camelCase for API compatibility)
 */
export interface PriceCalculationInput {
  roomSelection: RoomSelectionWithPrice;
  extrasSelection?: BookingExtraSelection;
  depositEnabled: boolean;
  depositPercentage: number | null;
}

/**
 * Result of price calculation (camelCase for API compatibility)
 */
export interface PriceCalculationResult {
  roomsAmount: number;
  extrasAmount: number;
  totalAmount: number;
  depositAmount: number | null;
}

/**
 * Room validation result
 */
export interface RoomValidationResult {
  isValid: boolean;
  errors: string[];
  roomTypeCountId: string;
}

/**
 * Extras validation result
 */
export interface ExtrasValidationResult {
  isValid: boolean;
  errors: string[];
  extraCode: string;
}

/**
 * Room type count data from database
 */
export interface RoomTypeCountData {
  id: string;
  room_type: string;
  price_per_person: number | null;
  is_bookable: boolean;
  count: number;
  price_label: string | null;
}

/**
 * Extras config data from database
 */
export interface ExtrasConfigData {
  code: string;
  name: string;
  description?: string;
  price_type: "per_person" | "per_booking";
  unit_price: number;
  max_quantity: number | null;
  is_default_selected?: boolean;
  is_active: boolean;
}

// =====================================================
// Validation Functions
// =====================================================

/**
 * Validate room selection against database room type counts
 * 
 * @param roomSelection - Room selection from user input
 * @param roomTypeCountsMap - Map of room_type_count_id -> RoomTypeCountData
 * @returns Array of validation results
 */
export function validateRoomSelection(
  roomSelection: BookingRoomSelection,
  roomTypeCountsMap: Map<string, RoomTypeCountData>,
): RoomValidationResult[] {
  const results: RoomValidationResult[] = [];

  for (const room of roomSelection) {
    const errors: string[] = [];
    const roomTypeCount = roomTypeCountsMap.get(room.room_type_count_id);

    // Check if room type exists
    if (!roomTypeCount) {
      errors.push(`Room type ${room.room_type_count_id} not found`);
      results.push({
        isValid: false,
        errors,
        roomTypeCountId: room.room_type_count_id,
      });
      continue;
    }

    // Check if room is bookable
    if (!roomTypeCount.is_bookable) {
      errors.push(`Room type ${room.room_type_count_id} is not bookable`);
    }

    // Check if price exists
    if (roomTypeCount.price_per_person === null || roomTypeCount.price_per_person <= 0) {
      errors.push(`Room type ${room.room_type_count_id} has invalid price`);
    }

    // Check if quantity is within available count
    if (room.quantity > roomTypeCount.count) {
      errors.push(
        `Requested quantity (${room.quantity}) exceeds available count (${roomTypeCount.count}) for room type ${room.room_type_count_id}`,
      );
    }

    // Check if quantity is positive
    if (room.quantity <= 0) {
      errors.push(`Quantity must be positive for room type ${room.room_type_count_id}`);
    }

    results.push({
      isValid: errors.length === 0,
      errors,
      roomTypeCountId: room.room_type_count_id,
    });
  }

  return results;
}

/**
 * Validate extras selection against database extras config
 * 
 * @param extrasSelection - Extras selection from user input
 * @param extrasConfigMap - Map of extra_code -> ExtrasConfigData
 * @returns Array of validation results
 */
export function validateExtrasSelection(
  extrasSelection: BookingExtraSelection | undefined,
  extrasConfigMap: Map<string, ExtrasConfigData>,
): ExtrasValidationResult[] {
  const results: ExtrasValidationResult[] = [];

  if (!extrasSelection || extrasSelection.length === 0) {
    return results; // Empty selection is valid
  }

  for (const extra of extrasSelection) {
    const errors: string[] = [];
    const extraConfig = extrasConfigMap.get(extra.extra_code);

    // Check if extra exists
    if (!extraConfig) {
      errors.push(`Extra ${extra.extra_code} not found`);
      results.push({
        isValid: false,
        errors,
        extraCode: extra.extra_code,
      });
      continue;
    }

    // Check if extra is active
    if (!extraConfig.is_active) {
      errors.push(`Extra ${extra.extra_code} is not active`);
    }

    // Check if price matches
    if (extra.unit_price !== extraConfig.unit_price) {
      errors.push(
        `Price mismatch for extra ${extra.extra_code}: expected ${extraConfig.unit_price}, got ${extra.unit_price}`,
      );
    }

    // Check if price type matches
    if (extra.price_type !== extraConfig.price_type) {
      errors.push(
        `Price type mismatch for extra ${extra.extra_code}: expected ${extraConfig.price_type}, got ${extra.price_type}`,
      );
    }

    // Check if quantity is within max_quantity (if set)
    if (extraConfig.max_quantity !== null && extra.quantity > extraConfig.max_quantity) {
      errors.push(
        `Requested quantity (${extra.quantity}) exceeds max quantity (${extraConfig.max_quantity}) for extra ${extra.extra_code}`,
      );
    }

    // Check if quantity is positive
    if (extra.quantity <= 0) {
      errors.push(`Quantity must be positive for extra ${extra.extra_code}`);
    }

    results.push({
      isValid: errors.length === 0,
      errors,
      extraCode: extra.extra_code,
    });
  }

  return results;
}

// =====================================================
// Calculation Functions
// =====================================================

/**
 * Calculate rooms amount from room selection
 * Formula: Σ (quantity × unit_price_per_person)
 * 
 * IMPORTANT: Occupancy is NOT used in price calculation
 * Occupancy is only metadata for room assignment later
 * 
 * @param roomSelection - Room selection with prices
 * @returns Total rooms amount
 */
export function computeRoomsAmount(
  roomSelection: RoomSelectionWithPrice,
): number {
  let total = 0;

  for (const room of roomSelection) {
    // Formula: quantity × unit_price_per_person
    // Occupancy is NOT multiplied (it's metadata only)
    const roomPrice = room.quantity * room.unit_price_per_person;
    total += roomPrice;
  }

  // Round to 2 decimal places
  return Math.round(total * 100) / 100;
}

/**
 * Calculate extras amount from extras selection
 * 
 * per_person: unit_price × quantity
 * per_booking: unit_price (quantity ignored)
 * 
 * @param extrasSelection - Extras selection
 * @returns Total extras amount
 */
export function computeExtrasAmount(
  extrasSelection: BookingExtraSelection | undefined,
): number {
  if (!extrasSelection || extrasSelection.length === 0) {
    return 0;
  }

  let total = 0;

  for (const extra of extrasSelection) {
    if (extra.price_type === "per_person") {
      // Per person: multiply unit_price by quantity
      total += extra.unit_price * extra.quantity;
    } else if (extra.price_type === "per_booking") {
      // Per booking: unit_price only (quantity doesn't affect price)
      total += extra.unit_price;
    }
  }

  // Round to 2 decimal places
  return Math.round(total * 100) / 100;
}

/**
 * Calculate total amount from rooms and extras
 * 
 * @param roomsAmount - Total rooms amount
 * @param extrasAmount - Total extras amount
 * @returns Total amount
 */
export function computeTotals(
  roomsAmount: number,
  extrasAmount: number,
): number {
  // Round intermediate results first
  const roomsRounded = Math.round(roomsAmount * 100) / 100;
  const extrasRounded = Math.round(extrasAmount * 100) / 100;
  const total = roomsRounded + extrasRounded;

  // Round final result to 2 decimal places
  return Math.round(total * 100) / 100;
}

/**
 * Calculate deposit amount
 * 
 * @param totalAmount - Total booking amount
 * @param depositEnabled - Whether deposit is enabled
 * @param depositPercentage - Deposit percentage (0-100)
 * @returns Deposit amount or null if disabled
 */
export function computeDeposit(
  totalAmount: number,
  depositEnabled: boolean,
  depositPercentage: number | null,
): number | null {
  if (!depositEnabled || depositPercentage === null) {
    return null;
  }

  // Validate percentage
  if (depositPercentage < 0 || depositPercentage > 100) {
    throw new Error(`Invalid deposit percentage: ${depositPercentage}. Must be between 0 and 100.`);
  }

  // Formula: round(totalAmount × (depositPercentage / 100))
  const deposit = totalAmount * (depositPercentage / 100);

  // Round to 2 decimal places
  return Math.round(deposit * 100) / 100;
}

/**
 * Calculate total pilgrims count from room selection
 * Formula: sum(room_selection[].quantity)
 * 
 * IMPORTANT: NOT occupancy × quantity
 * Occupancy is metadata for room assignment, not for counting pilgrims
 * 
 * @param roomSelection - Room selection
 * @returns Total pilgrims count
 */
export function calculateTotalPilgrims(
  roomSelection: BookingRoomSelection,
): number {
  return roomSelection.reduce((sum, room) => sum + room.quantity, 0);
}

// =====================================================
// Main Price Calculation Function
// =====================================================

/**
 * Main price calculation function (pure business logic)
 * Calculates rooms, extras, total, and deposit amounts
 * 
 * @param input - Price calculation parameters
 * @returns Calculated price breakdown
 */
export function calculatePrice(
  input: PriceCalculationInput,
): PriceCalculationResult {
  // 1. Calculate rooms amount
  // Formula: Σ (quantity × unit_price_per_person)
  // Occupancy is NOT used in calculation (metadata only)
  const roomsAmount = computeRoomsAmount(input.roomSelection);

  // 2. Calculate extras amount
  const extrasAmount = computeExtrasAmount(input.extrasSelection);

  // 3. Calculate total amount
  const totalAmount = computeTotals(roomsAmount, extrasAmount);

  // 4. Calculate deposit amount (if enabled)
  const depositAmount = computeDeposit(
    totalAmount,
    input.depositEnabled,
    input.depositPercentage,
  );

  return {
    roomsAmount,
    extrasAmount,
    totalAmount,
    depositAmount,
  };
}

/**
 * Assert that price snapshot matches recalculation within tolerance
 * Used for sanity checks in booking-checkout
 * 
 * @param snapshotTotal - Stored total amount from booking
 * @param recalculatedTotal - Recalculated total amount
 * @param toleranceInCents - Tolerance in cents (default: 0 = exact match)
 * @returns true if prices match within tolerance, false otherwise
 */
export function assertPriceSnapshotMatchesRecalculation(
  snapshotTotal: number,
  recalculatedTotal: number,
  toleranceInCents: number = 0,
): boolean {
  const differenceInCents = Math.abs(snapshotTotal - recalculatedTotal) * 100;
  return differenceInCents <= toleranceInCents;
}
