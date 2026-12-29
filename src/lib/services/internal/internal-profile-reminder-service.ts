import { sendBrandedProfileReminder } from '@/lib/email';
import { completeProfileLink } from '@/lib/services/booking/complete-profile-link';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from './internal-service-errors';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface ProfileReminderInput {
  tokenId: string;
  customerEmail: string;
  customerName: string;
  bookingNumber: string;
  expiresInHours: number;
  organizationId: string;
}

interface ProfileReminderResult {
  success: boolean;
  email: string;
}

// -----------------------------------------------------------
// Validation
// -----------------------------------------------------------

function validateProfileReminderInput(input: ProfileReminderInput): void {
  const missingFields =
    !input.tokenId ||
    !input.customerEmail ||
    !input.customerName ||
    !input.bookingNumber ||
    typeof input.expiresInHours !== 'number' ||
    !input.organizationId;

  if (missingFields) {
    throw new InternalValidationError(
      'tokenId, customerEmail, customerName, bookingNumber, expiresInHours, organizationId are required',
    );
  }
}

// -----------------------------------------------------------
// Tenant verification
// -----------------------------------------------------------

interface CompletionToken {
  bookingId: string;
  token: string;
}

async function resolveToken(tokenId: string): Promise<CompletionToken> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('booking_id, token')
    .eq('id', tokenId)
    .single();

  if (error || !data) {
    console.error('[internal-profile-reminder-service] token lookup failed:', error);
    throw new InternalNotFoundError('Token not found');
  }
  return { bookingId: data.booking_id as string, token: data.token as string };
}

async function verifyBookingBelongsToOrganization(params: {
  bookingId: string;
  organizationId: string;
}): Promise<void> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id')
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-profile-reminder-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendProfileReminder(
  input: ProfileReminderInput,
): Promise<ProfileReminderResult> {
  validateProfileReminderInput(input);
  const { organizationId } = input;
  const { bookingId, token } = await resolveToken(input.tokenId);
  await verifyBookingBelongsToOrganization({ bookingId, organizationId });

  const [{ branding }, completionLink] = await Promise.all([
    getOrganizationBranding(organizationId),
    completeProfileLink({ organizationId, token }),
  ]);

  const emailResult = await sendBrandedProfileReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    completionLink,
    expiresInHours: input.expiresInHours,
    branding,
    organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, email: input.customerEmail };
}
