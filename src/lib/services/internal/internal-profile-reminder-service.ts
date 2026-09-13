import { sendBrandedProfileReminder } from '@/lib/email';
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
  completionLink: string;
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
    !input.completionLink ||
    typeof input.expiresInHours !== 'number' ||
    !input.organizationId;

  if (missingFields) {
    throw new InternalValidationError(
      'tokenId, customerEmail, customerName, bookingNumber, completionLink, expiresInHours, organizationId are required',
    );
  }
}

// -----------------------------------------------------------
// Tenant verification
// -----------------------------------------------------------

async function resolveTokenBookingId(tokenId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('booking_id')
    .eq('id', tokenId)
    .single();

  if (error || !data) {
    console.error('[internal-profile-reminder-service] token lookup failed:', error);
    throw new InternalNotFoundError('Token not found');
  }
  return data.booking_id as string;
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
  const bookingId = await resolveTokenBookingId(input.tokenId);
  await verifyBookingBelongsToOrganization({ bookingId, organizationId: input.organizationId });

  const { branding } = await getOrganizationBranding(input.organizationId);

  const emailResult = await sendBrandedProfileReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    completionLink: input.completionLink,
    expiresInHours: input.expiresInHours,
    branding,
    organizationId: input.organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, email: input.customerEmail };
}
