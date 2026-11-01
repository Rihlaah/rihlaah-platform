// Maps a booking's persisted `payment_provider` value (any of the synonyms
// PaymentSection.tsx's PaymentProviders config accepts) to the canonical
// radio value the CelebrityHolidaysHadj payment-method list uses: 'ideal' | 'bancontact'
// | 'creditcard' | 'cash'. Used to seed the booking-failed retry page's radio
// selection from the booking row (card #270).
const CREDIT_CARD_SYNONYMS = new Set(['credit_card', 'credit_debit', 'card', 'creditcard']);
const CASH_SYNONYMS = new Set(['cash', 'contant_betaling', 'contante_betaling']);
const CANONICAL_KEYS = new Set(['ideal', 'bancontact', 'online']);

export function normalizePaymentProviderKey(raw: string | null | undefined): string {
  const key = (raw ?? '').toLowerCase().trim();

  if (CREDIT_CARD_SYNONYMS.has(key)) {
    return 'creditcard';
  }
  if (CASH_SYNONYMS.has(key)) {
    return 'cash';
  }
  if (CANONICAL_KEYS.has(key)) {
    return key;
  }
  return '';
}
