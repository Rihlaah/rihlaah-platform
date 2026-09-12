import { computePersonsAmount, computePersonsDiscount } from './person-amounts';

import type { PersonTypeConfig } from '@/lib/types/person-type';

export interface RoomLineInput {
  quantity: number;
  pricePerPerson: number;
}

export interface ExtraLineInput {
  quantity: number;
  unitPrice: number;
  priceType: 'per_person' | 'per_booking';
}

export interface BookingPriceInput {
  roomLines: RoomLineInput[];
  extraLines: ExtraLineInput[];
  travelers: Record<string, number>;
  personTypes: PersonTypeConfig[];
  promoDiscount?: number;
  depositEnabled: boolean;
  depositPercentage: number;
}

export interface BookingPriceResult {
  roomsAmount: number;
  personsAmount: number;
  personsDiscountAmount: number;
  extrasAmount: number;
  totalAmount: number;
  depositAmount: number;
}

function sumRoomLines(roomLines: RoomLineInput[]): number {
  return roomLines.reduce((total, line) => total + line.quantity * line.pricePerPerson, 0);
}

// Mirrors calculateExtraPrice in bookingPriceUtils.ts: per_booking charges the
// unit price once when quantity > 0, per_person multiplies by quantity.
function extraLineAmount(line: ExtraLineInput): number {
  if (line.priceType === 'per_booking') {
    return line.quantity > 0 ? line.unitPrice : 0;
  }
  return line.quantity * line.unitPrice;
}

function sumExtraLines(extraLines: ExtraLineInput[]): number {
  return extraLines.reduce((total, line) => total + extraLineAmount(line), 0);
}

// Mirrors useBookingFlow.tsx's deposit_amount calculation: raw percentage of
// the total, no rounding — kept identical so the two never disagree on cents.
function calculateDepositAmount(
  totalAmount: number,
  depositEnabled: boolean,
  depositPercentage: number,
): number {
  return depositEnabled ? totalAmount * (depositPercentage / 100) : 0;
}

/**
 * Pure pricing engine (Card #240 slice P1). Formula:
 * `total = rooms + persons_amount + extras − persons_discount − promo_discount`.
 * Room and extras math is intentionally identical to the existing
 * `calculateBookingPrices` in `bookingPriceUtils.ts` so both agree to the
 * cent for configs with no price rules (all person types `none`).
 */
export function calculateBookingPrice(input: BookingPriceInput): BookingPriceResult {
  const roomsAmount = sumRoomLines(input.roomLines);
  const extrasAmount = sumExtraLines(input.extraLines);
  const personsAmount = computePersonsAmount(input.travelers, input.personTypes);
  const personsDiscountAmount = computePersonsDiscount(input.travelers, input.personTypes);
  const promoDiscount = input.promoDiscount ?? 0;
  const totalAmount =
    roomsAmount + personsAmount + extrasAmount - personsDiscountAmount - promoDiscount;
  const depositAmount = calculateDepositAmount(
    totalAmount,
    input.depositEnabled,
    input.depositPercentage,
  );
  return {
    roomsAmount,
    personsAmount,
    personsDiscountAmount,
    extrasAmount,
    totalAmount,
    depositAmount,
  };
}
