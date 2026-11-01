// Subjects of the booker's payment mails, shared by the sender and the
// mail_logs row so the log shows what the booker really received (card #456).

export function paymentReceiptSubject(bookingNumber: string): string {
  return `Betaling ontvangen voor boeking ${bookingNumber}`;
}

export function paymentFailedSubject(bookingNumber: string): string {
  return `Betaling niet gelukt voor boeking ${bookingNumber}`;
}
