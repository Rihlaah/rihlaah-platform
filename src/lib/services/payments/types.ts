// Shared vocabulary of the payment seam (Mollie plan v3 §2.3, card #307).
// processCheckout picks a processor per organization; each processor adapter
// turns a checkout request into a hosted-checkout URL plus the processor's
// own payment id.

export type ProcessorName = 'stripe' | 'mollie';

export interface CheckoutIntent {
  bookingId: string;
  bookingNumber: string;
  organizationId: string;
  paymentId?: string;
  amountCents: number;
  description: string;
  method: string | null;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
  metadata: Record<string, string>;
}

// `url` stays nullable because Stripe types Checkout Session URLs as
// `string | null`; the Stripe path returns it unchanged.
export interface CheckoutOutcome {
  url: string | null;
  externalId: string;
  externalStatus: string;
}

export interface PaymentStatusSnapshot {
  normalized: 'initiated' | 'paid' | 'failed';
  externalStatus: string;
  checkoutUrl?: string;
}

export class PaymentConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentConfigError';
  }
}

export class MollieNotReadyError extends Error {
  readonly code: string;

  constructor(code: string, dutchMessage: string) {
    super(dutchMessage);
    this.name = 'MollieNotReadyError';
    this.code = code;
  }
}

export class MollieTransientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MollieTransientError';
  }
}

export class MollieAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MollieAuthError';
  }
}

export class MollieValidationError extends Error {
  readonly field: string | undefined;
  readonly detail: string;

  constructor(field: string | undefined, detail: string) {
    super(field ? `Mollie rejected ${field}: ${detail}` : `Mollie rejected the request: ${detail}`);
    this.name = 'MollieValidationError';
    this.field = field;
    this.detail = detail;
  }
}

export class MollieDisconnectedError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`Mollie connection unavailable (${reason})`);
    this.name = 'MollieDisconnectedError';
    this.reason = reason;
  }
}
