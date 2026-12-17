import type { AmendmentSnapshot } from './amendment/amendment-snapshot-diff';
import type { AmendmentMailInput } from './amendment-mail-input';
import type { AmendmentCompletionBlock, AmendmentMoneyBlock } from '@/emails/BookingAmendmentEmail';
import type { BookingBalance } from '@/lib/utils/booking-balance-summary';

const CENT = 0.01;

function buildPayBlock(params: {
  input: AmendmentMailInput;
  balance: BookingBalance | null;
}): AmendmentMoneyBlock | null {
  const { input, balance } = params;
  const hasOpenBalance = balance !== null && balance.balance > CENT;
  if (!input.paymentLink && !hasOpenBalance) {
    return null;
  }
  const open = hasOpenBalance ? balance.balance : (input.paymentLink?.amount ?? 0);
  return {
    kind: 'pay',
    paid: balance ? balance.net_paid : null,
    open,
    paymentUrl: input.paymentLink?.url ?? null,
  };
}

type MailRefund = NonNullable<AmendmentMailInput['refund']>;

function refundBlockOf(refund: MailRefund): AmendmentMoneyBlock | null {
  const refunded = refund.online + refund.cash;
  return refunded > 0 ? { kind: 'refund', amount: refunded, online: refund.online } : null;
}

function creditBlockOf(refund: MailRefund): AmendmentMoneyBlock | null {
  return refund.kept > 0 ? { kind: 'credit', amount: refund.kept } : null;
}

function buildRefundBlock(refund: AmendmentMailInput['refund']): AmendmentMoneyBlock | null {
  if (!refund) {
    return null;
  }
  return refundBlockOf(refund) ?? creditBlockOf(refund);
}

/**
 * Which money sentence the mail shows: a payment link (or an open balance),
 * a refund that was started, or a credit that stays on the booking.
 */
export function buildAmendmentMoneyBlock(params: {
  input: AmendmentMailInput;
  balance: BookingBalance | null;
}): AmendmentMoneyBlock | null {
  if (params.input.paymentLink) {
    return buildPayBlock(params);
  }
  return buildRefundBlock(params.input.refund) ?? buildPayBlock(params);
}

function readIdList(result: Record<string, unknown> | null, key: string): string[] {
  const value = result?.[key];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

function personDisplayName(person: NonNullable<AmendmentSnapshot['pilgrims']>[number]): string {
  return [person.first_name, person.last_name].filter(Boolean).join(' ').trim();
}

/** Names of the added + replaced persons, read from the after-snapshot. */
export function readPersonsToComplete(
  after: AmendmentSnapshot,
  result: Record<string, unknown> | null,
): string[] {
  const ids = new Set([
    ...readIdList(result, 'added_booking_pilgrim_ids'),
    ...readIdList(result, 'replaced_booking_pilgrim_ids'),
  ]);
  return (after.pilgrims ?? [])
    .filter((person) => ids.has(person.booking_pilgrim_id))
    .map(personDisplayName)
    .filter(Boolean);
}

function buildCompleteProfileUrl(token: string): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
  return `${siteUrl}/booking/complete-profile?token=${encodeURIComponent(token)}`;
}

export function buildAmendmentCompletionBlock(params: {
  input: AmendmentMailInput;
  after: AmendmentSnapshot;
  result: Record<string, unknown> | null;
}): AmendmentCompletionBlock | null {
  if (!params.input.completionToken) {
    return null;
  }
  const names = readPersonsToComplete(params.after, params.result);
  return {
    names,
    url: buildCompleteProfileUrl(params.input.completionToken),
  };
}
