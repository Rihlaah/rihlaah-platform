// The one Dutch label map for payment methods and payment statuses
// (DECISIONS §B). Raw enum values must never reach the screen or a mail:
// unknown values fall back to a Dutch "Onbekend".
// Minimal version for the payment mails (card #456); sibling slice PB1 adds
// the full map in this same file.

export const UNKNOWN_LABEL = 'Onbekend';

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Contant',
  contant: 'Contant',
  bank_transfer: 'Overschrijving',
  ideal: 'iDEAL',
  card: 'Creditcard',
  creditcard: 'Creditcard',
  credit_card: 'Creditcard',
  bancontact: 'Bancontact',
  link: 'Betaallink',
  payment_link: 'Betaallink',
  online: 'Online',
  stripe: 'Stripe',
  mollie: 'Mollie',
  imported: 'Geïmporteerd',
  other: 'Overig',
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'In behandeling',
  initiated: 'Gestart',
  paid: 'Betaald',
  succeeded: 'Betaald',
  failed: 'Mislukt',
  expired: 'Verlopen',
  refund_pending: 'Terugbetaling aangevraagd',
  refunded: 'Terugbetaald',
  cancelled: 'Geannuleerd',
  canceled: 'Geannuleerd',
};

function lookupLabel(labels: Record<string, string>, value: string | null | undefined): string {
  const key = (value ?? '').toString().trim().toLowerCase();
  return labels[key] ?? UNKNOWN_LABEL;
}

export function paymentMethodLabel(value: string | null | undefined): string {
  return lookupLabel(PAYMENT_METHOD_LABELS, value);
}

export function paymentStatusLabel(value: string | null | undefined): string {
  return lookupLabel(PAYMENT_STATUS_LABELS, value);
}
