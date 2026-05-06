import { sendBrandedProfileReminder } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';

import { InternalEmailError, InternalValidationError } from './internal-service-errors';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface ProfileReminderInput {
  tokenId?: string;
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
    !input.customerEmail ||
    !input.customerName ||
    !input.bookingNumber ||
    !input.completionLink ||
    typeof input.expiresInHours !== 'number' ||
    !input.organizationId;

  if (missingFields) {
    throw new InternalValidationError(
      'customerEmail, customerName, bookingNumber, completionLink, expiresInHours, organizationId are required',
    );
  }
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

export async function sendProfileReminder(
  input: ProfileReminderInput,
): Promise<ProfileReminderResult> {
  validateProfileReminderInput(input);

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
