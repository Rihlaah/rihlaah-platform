import { expireOpenSessionsOfBooking } from '@/lib/services/booking/expire-open-checkout';
import {
  getBookingStripeClient,
  startStripeCheckout,
} from '@/lib/services/payments/stripe-checkout-adapter';

import { CheckoutConflictError } from './checkout-conflict-error';
import {
  attachStripeSession,
  discardInitiatedRow,
  fetchInitiatedStripeSessions,
  initiateStripePayment,
  markStripeSessionRowExpired,
} from './stored-stripe-sessions';
import { decideStoredSessionAction } from './stripe-session-decision';
import { toStripeUpstreamError } from './stripe-upstream-error';

import type { StoredStripeSessionRow } from './stored-stripe-sessions';
import type { StoredSessionSnapshot } from './stripe-session-decision';
import type { CheckoutResult } from '@/lib/services/booking/booking-types';
import type { StripeCheckoutInput } from '@/lib/services/payments/stripe-checkout-adapter';

// The Stripe branch of processCheckout (card #439, PLAT-140/142/146): one
// open Checkout session per booking. A POST reuses the stored open session
// for the same amount; any other open session of the booking is expired
// before a new one is created and stored. UC-CHAOS-031: of parallel calls
// only the first database claim goes on to Stripe. UC-CHAOS-011/013: when Stripe is
// unreachable no session is started and the call answers 503.

const MILLISECONDS_PER_SECOND = 1000;
const CENTS_PER_EURO = 100;

export interface StripeBookingCheckoutInput extends StripeCheckoutInput {
  bookingCreatedAt: string;
}

interface SessionContext {
  stripeAccount: string;
  amountCents: number;
  nowSeconds: number;
}

export async function runStripeBookingCheckout(
  input: StripeBookingCheckoutInput,
): Promise<CheckoutResult> {
  const context = buildSessionContext(input);
  const reusable = await reuseStoredSession(input.booking.id, context);
  if (reusable) {
    return reusable;
  }
  return createStoredSession(input, context);
}

async function reuseStoredSession(
  bookingId: string,
  context: SessionContext,
): Promise<CheckoutResult | null> {
  const rows = await fetchInitiatedStripeSessions(bookingId);
  return settleStoredSessions(rows, context);
}

function buildSessionContext(input: StripeBookingCheckoutInput): SessionContext {
  return {
    stripeAccount: input.organization.stripe_account_id ?? '',
    amountCents: Math.round(input.paymentAmount * CENTS_PER_EURO),
    nowSeconds: Math.floor(Date.now() / MILLISECONDS_PER_SECOND),
  };
}

// Newest first: the first reusable session wins, every other open one is expired.
async function settleStoredSessions(
  rows: StoredStripeSessionRow[],
  context: SessionContext,
): Promise<CheckoutResult | null> {
  let reusable: CheckoutResult | null = null;
  for (const row of rows) {
    const outcome = await settleStoredSession(row, context, reusable === null);
    reusable = reusable ?? outcome;
  }
  return reusable;
}

async function settleStoredSession(
  row: StoredStripeSessionRow,
  context: SessionContext,
  mayReuse: boolean,
): Promise<CheckoutResult | null> {
  const sessionId = row.stripe_checkout_session_id;
  const snapshot = await retrieveSessionSnapshot(sessionId, context.stripeAccount);
  const action = decideStoredSessionAction(snapshot, context, context.nowSeconds);
  if (action === 'completed') {
    throw new CheckoutConflictError('PAYMENT_ALREADY_COMPLETED');
  }
  if (action === 'reuse' && mayReuse) {
    return { url: snapshot?.url ?? null, session_id: sessionId };
  }
  if (action === 'reuse' || action === 'expire') {
    await expireStoredSession(row, context.stripeAccount);
  }
  if (action === 'mark_expired') {
    await markStripeSessionRowExpired(row.id);
  }
  return null;
}

async function retrieveSessionSnapshot(
  sessionId: string,
  stripeAccount: string,
): Promise<StoredSessionSnapshot | null> {
  try {
    const session = await getBookingStripeClient().checkout.sessions.retrieve(
      sessionId,
      {},
      { stripeAccount },
    );
    return {
      status: session.status ?? null,
      url: session.url ?? null,
      expiresAt: session.expires_at ?? null,
      amountTotalCents: session.amount_total ?? null,
    };
  } catch (error) {
    logStripeWarning('could not retrieve the stored Checkout session', sessionId, error);
    return null;
  }
}

// An open session that cannot be expired might still be paid; refusing a new
// one keeps the booking at one payable session (PLAT-146).
async function expireStoredSession(
  row: StoredStripeSessionRow,
  stripeAccount: string,
): Promise<void> {
  const sessionId = row.stripe_checkout_session_id;
  try {
    await getBookingStripeClient().checkout.sessions.expire(sessionId, {}, { stripeAccount });
  } catch (error) {
    logStripeWarning('could not expire the stored Checkout session', sessionId, error);
    throw error;
  }
  await markStripeSessionRowExpired(row.id);
}

// Sessions created before the session id was stored, or created at Stripe
// after our call gave up (a timeout), have no row; they are found on the
// connected account through their booking_id metadata. When Stripe cannot
// be asked, no new session is started.
async function expireUnstoredSessions(input: StripeBookingCheckoutInput): Promise<void> {
  await expireOpenSessionsOfBooking(
    {
      organizationId: input.booking.organization_id,
      bookingId: input.booking.id,
      createdAt: input.bookingCreatedAt,
    },
    input.organization.stripe_account_id ?? '',
  );
}

// UC-CHAOS-031: the first read (before the claim) is only a fast path. A call
// that read nothing may claim the booking after the first call attached its
// session, so the stored sessions are read again once the claim is held. The
// claim row has no session id yet, so that read never returns it. A reusable
// session means this call's row is not needed: it is discarded and both calls
// answer with the same session.
async function createStoredSession(
  input: StripeBookingCheckoutInput,
  context: SessionContext,
): Promise<CheckoutResult> {
  const rowId = await initiateStripePayment({
    bookingId: input.booking.id,
    amount: input.paymentAmount,
    paymentType: input.paymentMethod === 'deposit' ? 'deposit' : 'full',
  });
  try {
    const reusable = await reuseStoredSession(input.booking.id, context);
    if (reusable) {
      await discardInitiatedRow(rowId);
      return reusable;
    }
    await expireUnstoredSessions(input);
    const outcome = await startStripeCheckout(input);
    await attachStripeSession(rowId, outcome.externalId);
    return { url: outcome.url, session_id: outcome.externalId };
  } catch (error) {
    await discardInitiatedRow(rowId);
    throw toStripeUpstreamError(error);
  }
}

function logStripeWarning(message: string, sessionId: string, error: unknown): void {
  console.warn(`[booking/checkout] ${message}`, {
    sessionId,
    message: error instanceof Error ? error.message : String(error),
  });
}
