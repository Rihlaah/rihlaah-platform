import { activatePilgrimsForBooking } from '@/lib/services/booking/booking-completion-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { InternalNotFoundError, InternalValidationError } from './internal-service-errors';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface PilgrimActivationInput {
  bookingId: string;
  organizationId: string;
}

interface PilgrimActivationResult {
  success: boolean;
  activated: number;
  skipped: number;
  accountPagesMissing: number;
}

// -----------------------------------------------------------
// Validation
// -----------------------------------------------------------

function validatePilgrimActivationInput(input: PilgrimActivationInput): void {
  const missingFields =
    typeof input.bookingId !== 'string' ||
    !input.bookingId ||
    typeof input.organizationId !== 'string' ||
    !input.organizationId;

  if (missingFields) {
    throw new InternalValidationError('bookingId and organizationId are required');
  }
}

// -----------------------------------------------------------
// Tenant verification
// -----------------------------------------------------------

async function verifyBookingBelongsToOrganization(input: PilgrimActivationInput): Promise<void> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id')
    .eq('id', input.bookingId)
    .eq('organization_id', input.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-pilgrim-activation-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendPilgrimActivation(
  input: PilgrimActivationInput,
): Promise<PilgrimActivationResult> {
  validatePilgrimActivationInput(input);
  await verifyBookingBelongsToOrganization(input);

  const counts = await activatePilgrimsForBooking(input);

  return { success: true, ...counts };
}
