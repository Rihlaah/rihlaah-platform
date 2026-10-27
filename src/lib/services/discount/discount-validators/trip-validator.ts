import type { ValidateDiscountResult } from '../discount-validation-orchestrator';
import type { DiscountCodeTrip } from '@/lib/types';

interface DiscountWithTrips {
  applies_to_all_trips: boolean;
  discount_code_trips: DiscountCodeTrip[] | null;
}

export function validateDiscountTrip(
  discount: DiscountWithTrips,
  tripId: string,
): ValidateDiscountResult | null {
  if (discount.applies_to_all_trips) {
    return null;
  }

  const tripIds = discount.discount_code_trips?.map((dct) => dct.trip_id) ?? [];

  if (!tripIds.includes(tripId)) {
    return {
      success: false,
      message: 'Code niet geldig voor deze reis.',
      discountAmount: 0,
      refusal: 'DISCOUNT_INVALID',
    };
  }

  return null;
}
