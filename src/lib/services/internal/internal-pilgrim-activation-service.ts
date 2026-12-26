import { getsStartMail } from '@/lib/services/app-access/start-app-access';
import { startAccessForBooking } from '@/lib/services/booking/booking-completion-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { InternalNotFoundError, InternalValidationError } from './internal-service-errors';

import type { StartedAppAccess } from '@/lib/services/app-access/start-app-access';
import type { AppStatus, NoAccessReason } from '@/lib/types/app-access';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface PilgrimActivationInput {
  bookingId: string;
  organizationId: string;
}

export interface PilgrimAccessLine {
  pilgrimId: string;
  status: AppStatus;
  /** Why there is no access; `mail_pending`: the start mail goes out now. */
  reason: NoAccessReason | null;
  accessFrom: string | null;
}

interface PilgrimActivationResult {
  success: boolean;
  /** Accounts that get a start mail now. */
  activated: number;
  /** Pilgrims that get none; `pilgrims` says why. */
  skipped: number;
  accountPagesMissing: number;
  pilgrims: PilgrimAccessLine[];
}

const distinctAccounts = (statuses: StartedAppAccess['statuses']) =>
  new Set(statuses.map(({ userId }) => userId)).size;

function toResult({ statuses, withoutAccountPages }: StartedAppAccess): PilgrimActivationResult {
  const waiting = statuses.filter(getsStartMail);
  const unmailed = waiting.filter(({ pilgrimId }) => withoutAccountPages.has(pilgrimId));
  const mailed = waiting.filter(({ pilgrimId }) => !withoutAccountPages.has(pilgrimId));
  return {
    success: true,
    activated: distinctAccounts(mailed),
    skipped: statuses.length - waiting.length,
    accountPagesMissing: distinctAccounts(unmailed),
    pilgrims: statuses.map(({ pilgrimId, status, reason, accessFrom }) => ({
      pilgrimId,
      status,
      reason,
      accessFrom,
    })),
  };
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

  return toResult(await startAccessForBooking(input));
}
