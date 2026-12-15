import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from './email-language';

// Subjects of the booker's payment mails, shared by the sender and the
// mail_logs row so the log shows what the booker really received (card #456).
// Card #703: written in the recipient's language; Dutch without one.

export function paymentReceiptSubject(
  bookingNumber: string,
  language: EmailLanguage = DUTCH_EMAIL_LANGUAGE,
): string {
  return language.translate('paymentReceipt.subject', { bookingNumber });
}

export function paymentFailedSubject(
  bookingNumber: string,
  language: EmailLanguage = DUTCH_EMAIL_LANGUAGE,
): string {
  return language.translate('paymentFailed.subject', { bookingNumber });
}
