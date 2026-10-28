// Dutch copy for the Stripe block on Mijn organisatie and the dashboard.

export const STRIPE_CONNECT_FAILED_COPY = 'Koppelen met Stripe is mislukt. Probeer het opnieuw.';
export const STRIPE_SESSION_COPY = 'Log in en probeer het koppelen met Stripe opnieuw.';
export const STRIPE_INCOMPLETE_TITLE = 'Stripe-koppeling niet afgerond';
export const STRIPE_CONTINUE_BUTTON = 'Verder met Stripe';
export const STRIPE_READY_TITLE = 'Stripe Gekoppeld (Klaar voor boeking)';
export const STRIPE_NOT_READY_BANNER =
  'Je kunt nog geen online betalingen ontvangen. Rond je Stripe-koppeling af.';

/** `?stripe_error=<reason>` set by the authorize callback; unknown reasons get the generic copy. */
export function describeStripeConnectError(reason: string | null): string {
  return reason === 'session' ? STRIPE_SESSION_COPY : STRIPE_CONNECT_FAILED_COPY;
}
