// Email Client Utilities
// Abstract email sending for booking module

import type { BookingEmailType } from "../booking/booking.types.ts";

/**
 * Template variables interface for booking emails
 */
export interface BookingEmailTemplateVariables {
  name?: string;
  bookingNumber?: string;
  amount?: number;
  depositAmount?: number | null;
  paymentStatus?: string;
  completionUrl?: string;
  [key: string]: any; // Allow additional template variables
}

/**
 * Send booking-related email
 * Abstract implementation - currently logs only
 * Future: will integrate with Resend.com or other email provider
 * 
 * @param params - Email parameters
 */
export async function sendBookingEmail(params: {
  to: string;
  type: BookingEmailType;
  subject: string;
  templateVariables: BookingEmailTemplateVariables;
  cc?: string;
  bcc?: string;
}): Promise<void> {
  const { to, type, subject, templateVariables, cc, bcc } = params;

  // Log email details (for now - no actual email provider)
  console.log("📧 Sending booking email:", {
    type,
    to,
    subject,
    templateVariables,
    cc: cc || undefined,
    bcc: bcc || undefined,
  });

  // TODO: Future implementation with Resend.com or other email provider
  // - Load HTML template based on type
  // - Replace placeholders with templateVariables
  // - Send via email provider API
  // - Handle errors and retries

  // For now, just log that email would be sent
  console.log(`✅ Email queued: ${type} to ${to} with subject "${subject}"`);
}

