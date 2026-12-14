import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import { documentTypeKey, documentTypeLabel } from '@/lib/passport-photo/document-types';
import { bookingStatusLabel, paymentStatusLabel } from '@/lib/utils/payment-labels';
import { detailStatusKey } from '@/lib/utils/pilgrim-detail-labels';

// Card #703: the Dutch words in the catalog are those of the label helpers.

const translate = dutchText('pilgrims');
const translateDetail = dutchText('pilgrims.detail');
const PAYMENT_STATUSES = [
  'pending',
  'initiated',
  'requires_action',
  'queued',
  'paid',
  'succeeded',
  'failed',
  'expired',
  'refund_pending',
  'refunded',
  'cancelled',
  'canceled',
  'bogus',
  null,
];

describe('detailStatusKey', () => {
  it.each(PAYMENT_STATUSES)('gives the Dutch payment status of %s', (value) => {
    expect(translateDetail(detailStatusKey(value))).toBe(paymentStatusLabel(value));
  });

  it.each(['confirmed', 'cancelled', 'pending'])(
    'gives the Dutch booking status of %s',
    (value) => {
      expect(translateDetail(detailStatusKey(value))).toBe(bookingStatusLabel(value));
    },
  );

  it('labels the booking payment states of the detail page', () => {
    expect(translateDetail(detailStatusKey('deposit_paid'))).toBe('Deels betaald');
    expect(translateDetail(detailStatusKey('overpaid'))).toBe('Tegoed');
    expect(translateDetail(detailStatusKey('awaiting_payment'))).toBe('Niet betaald');
  });
});

describe('documentTypeKey', () => {
  it.each([
    'paspoort',
    'passport',
    'visum',
    'visa',
    'certificaat',
    'verzekering',
    'overig',
    'pasfoto',
  ])('gives the Dutch label of %s', (value) => {
    const key = documentTypeKey(value);
    expect(key).not.toBeNull();
    expect(translate(key as string)).toBe(documentTypeLabel(value));
  });

  it('has no key for an unknown or empty type', () => {
    expect(documentTypeKey('iets anders')).toBeNull();
    expect(documentTypeKey(null)).toBeNull();
  });
});
