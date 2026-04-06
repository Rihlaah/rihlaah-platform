import { sendBrandedProfileReminder } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';

interface ProfileReminderInput {
  customerEmail: string;
  customerName: string;
  bookingNumber: string;
  completionLink: string;
  expiresInHours: number;
  organisationId: string;
}

export async function sendProfileReminderEmail(input: ProfileReminderInput): Promise<{
  success: boolean;
  email?: string;
  error?: string;
}> {
  const { branding } = await getOrganizationBranding(input.organisationId);

  const emailResult = await sendBrandedProfileReminder({
    to: input.customerEmail,
    customerName: input.customerName,
    bookingNumber: input.bookingNumber,
    completionLink: input.completionLink,
    expiresInHours: input.expiresInHours,
    branding,
    organisationId: input.organisationId,
  });

  if (!emailResult.success) {
    console.error('[profile-reminder] Failed to send email:', emailResult.error);
    return { success: false, error: 'Failed to send email' };
  }

  return { success: true, email: input.customerEmail };
}
