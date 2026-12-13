import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';
import { applyDiscountCodeRpc } from '@/lib/services/discount/apply-discount-code-rpc';

import { settleDiscountDecision } from './amendment-discount';
import { AmendmentDataError } from './amendment-errors';
import { type AmendmentTarget, loadAmendmentInput } from './amendment-input-loader';
import { roundMoney } from './amendment-money';
import { amendmentNewTotal, priceAmendment } from './amendment-pricer';

import type {
  AmendmentIssue,
  AmendmentLine,
  AmendmentPricing,
  RoomTypeSuggestion,
  TripSummary,
} from './amendment-types';
import type { BookingBalance } from '@/lib/utils/booking-balance-summary';

export interface AmendmentPreviewTrip {
  id: string;
  name: string;
  start_date: string | null;
}

/** Response of POST /api/organizer/bookings/[bookingId]/amendments/preview (card #645 §3). */
export interface AmendmentPreview {
  trip: { old: AmendmentPreviewTrip; new: AmendmentPreviewTrip | null };
  lines: AmendmentLine[];
  discount: { old: number; new: number };
  old_total: number;
  new_total: number;
  /** = new_total; the wizard sends it back to the apply route (409 PRICE_CHANGED). */
  expected_total: number;
  paid: number;
  balance_after: number;
  credit_after: number;
  deposit_amount: number | null;
  room_type_suggestions: RoomTypeSuggestion[];
  warnings: AmendmentIssue[];
  errors: AmendmentIssue[];
}

function previewTrip(trip: TripSummary): AmendmentPreviewTrip {
  return { id: trip.id, name: trip.name, start_date: trip.start_date };
}

function payMoreWarnings(pricing: AmendmentPricing, balanceAfter: number): AmendmentIssue[] {
  const removesDiscount =
    pricing.request.discount.action === 'remove' && pricing.discount.oldAmount > 0;
  return removesDiscount && balanceAfter > 0 ? [{ code: 'DISCOUNT_REMOVED_PAY_MORE' }] : [];
}

/**
 * Combines a settled pricing with booking_balance. `credit_after` is computed
 * before any newly retained fee (D1): the wizard decides on the fee later.
 */
export function buildAmendmentPreview(
  pricing: AmendmentPricing,
  balance: BookingBalance,
): AmendmentPreview {
  const newTotal = amendmentNewTotal(pricing);
  const paid = roundMoney(balance.net_paid);
  const open = roundMoney(newTotal - paid);
  const balanceAfter = Math.max(open, 0);
  return {
    trip: {
      old: previewTrip(pricing.oldTrip),
      new: pricing.newTrip ? previewTrip(pricing.newTrip) : null,
    },
    lines: pricing.lines,
    discount: { old: pricing.discount.oldAmount, new: pricing.discount.amount },
    old_total: pricing.oldTotal,
    new_total: newTotal,
    expected_total: newTotal,
    paid,
    balance_after: balanceAfter,
    credit_after: Math.max(-open, 0),
    deposit_amount: pricing.depositAmount,
    room_type_suggestions: pricing.roomTypeSuggestions,
    warnings: [...pricing.warnings, ...payMoreWarnings(pricing, balanceAfter)],
    errors: pricing.errors,
  };
}

/** Asks fn_apply_discount_code (on the new trip when it changes) for apply / replace. */
export async function settlePendingDiscount(
  pricing: AmendmentPricing,
  organizationId: string,
): Promise<AmendmentPricing> {
  if (!pricing.discount.pending || !pricing.discount.code) {
    return pricing;
  }
  const decision = await applyDiscountCodeRpc({
    organizationId,
    tripId: (pricing.newTrip ?? pricing.oldTrip).id,
    code: pricing.discount.code,
    subtotalAmount: pricing.amounts.grossAmount,
    paxCount: pricing.pax,
  });
  return settleDiscountDecision(pricing, decision);
}

/** Loads, prices and settles the discount; shared by preview and apply (ticket 14). */
export async function priceAmendmentForBooking(target: AmendmentTarget): Promise<AmendmentPricing> {
  const { booking, changes } = await loadAmendmentInput(target);
  return settlePendingDiscount(priceAmendment(booking, changes), target.organizationId);
}

export async function previewAmendment(target: AmendmentTarget): Promise<AmendmentPreview> {
  const pricing = await priceAmendmentForBooking(target);
  const balance = await fetchBookingBalance(target.bookingId);
  if (!balance) {
    throw new AmendmentDataError('booking_balance unavailable');
  }
  return buildAmendmentPreview(pricing, balance);
}
