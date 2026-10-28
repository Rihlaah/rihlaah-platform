import { BookingRefusalError } from '@/lib/services/booking/booking-errors';
import {
  findOnlinePaymentProblem,
  processorOf,
} from '@/lib/services/payment/online-payment-availability';

import { MollieNotReadyError } from './types';

import type { ProcessorName } from './types';
import type {
  OnlinePaymentOrganization,
  OnlinePaymentProblem,
} from '@/lib/services/payment/online-payment-availability';

// Decides which processor an organization checks out with and whether that
// processor can take a payment right now (plan v3 §2.3, card #307). The
// readiness rule itself is isOnlinePaymentAvailable / findOnlinePaymentProblem
// (card #297: one rule for booking create, checkout and the booking page);
// this module only turns a problem into the error each caller expects.

export type ProcessorOrganization = OnlinePaymentOrganization;

type MollieProblem = Extract<OnlinePaymentProblem, `MOLLIE_${string}`>;

const MOLLIE_PROBLEM_MESSAGES: Record<MollieProblem, string> = {
  MOLLIE_NOT_CONNECTED: 'Mollie is nog niet gekoppeld voor deze organisatie.',
  MOLLIE_CANNOT_RECEIVE_PAYMENTS: 'Het Mollie-account kan nog geen betalingen ontvangen.',
  MOLLIE_NO_ACTIVE_METHOD: 'Er is nog geen betaalmethode geactiveerd bij Mollie.',
};

export function resolveProcessorForOrganization(
  organization: ProcessorOrganization,
): ProcessorName {
  return processorOf(organization);
}

function isMollieProblem(problem: OnlinePaymentProblem): problem is MollieProblem {
  return problem in MOLLIE_PROBLEM_MESSAGES;
}

function toReadinessError(problem: OnlinePaymentProblem): Error {
  if (isMollieProblem(problem)) {
    return new MollieNotReadyError(problem, MOLLIE_PROBLEM_MESSAGES[problem]);
  }
  console.warn(`[payments] Stripe not connected: ${problem}`);
  return new BookingRefusalError('PAYMENT_PROVIDER_NOT_CONNECTED');
}

export function validateProcessorReady(
  organization: ProcessorOrganization,
  processor: ProcessorName,
): void {
  const problem = findOnlinePaymentProblem(organization, { processor });
  if (problem) {
    throw toReadinessError(problem);
  }
}
