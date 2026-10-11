// Which payment methods a trip/org's `payment_providers` config enables.
// The config keys are whatever the organizer's settings UI persisted over
// time, so every synonym is accepted here.
//
// Kept outside PaymentSection.tsx on purpose: that file is 'use client', and
// Next.js turns every export of a client module into a client reference on
// the server. The booking-failed retry endpoint (card #270) runs these checks
// server-side, and calling a client reference there throws "Attempted to
// call isCashEnabled() from the server" — surfacing as a 500 to the pilgrim.
export interface PaymentProviders {
  ideal?: boolean;
  IDEAL?: boolean;
  ideal_payment?: boolean;
  bancontact?: boolean;
  Bancontact?: boolean;
  bancontact_payment?: boolean;
  credit_card?: boolean;
  credit_debit?: boolean;
  'credit-/debetkaarten_(eer)'?: boolean;
  creditcard?: boolean;
  credit__debetkaarten__eer_?: boolean;
  cash?: boolean;
  contant_betaling?: boolean;
  contante_betaling?: boolean;
  [key: string]: boolean | undefined;
}

export function isIdealEnabled(providers: PaymentProviders): boolean {
  return !!(providers.ideal || providers.IDEAL || providers.ideal_payment);
}

export function isBancontactEnabled(providers: PaymentProviders): boolean {
  return !!(providers.bancontact || providers.Bancontact || providers.bancontact_payment);
}

export function isCreditCardEnabled(providers: PaymentProviders): boolean {
  return !!(
    providers.credit_card ||
    providers.credit_debit ||
    providers['credit-/debetkaarten_(eer)'] ||
    providers.creditcard ||
    providers.credit__debetkaarten__eer_
  );
}

export function isCashEnabled(providers: PaymentProviders): boolean {
  return !!(providers.cash || providers.contant_betaling || providers.contante_betaling);
}
