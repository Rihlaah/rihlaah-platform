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
  online?: boolean;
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

// Generic online payment for Stripe orgs: Stripe Checkout shows the methods
// enabled on the connected account, so the pilgrim picks no specific method.
export function isOnlineEnabled(providers: PaymentProviders): boolean {
  return !!providers.online;
}

export function isCashEnabled(providers: PaymentProviders): boolean {
  return !!(providers.cash || providers.contant_betaling || providers.contante_betaling);
}

// Card #307: an organization on Mollie can only take the methods Mollie has
// activated for its profile. A method whose mollie_methods status is known
// but not 'activated' (e.g. 'pending-review') is switched off under every
// synonym key; methods Mollie reports nothing about stay as configured, and
// cash never goes through a processor so it is never touched.
//
// G28 U-10: an organization that is not connected (no profile id, e.g. after
// "Ontkoppelen") or has no activated method at all cannot take any online
// payment, so every online method is switched off.
export interface ProcessorMethodSettings {
  payment_processor?: string | null;
  mollie_profile_id?: string | null;
  mollie_methods?: Record<string, string> | null;
}

const ONLINE_METHOD_SYNONYMS: Record<string, string[]> = {
  ideal: ['ideal', 'IDEAL', 'ideal_payment'],
  bancontact: ['bancontact', 'Bancontact', 'bancontact_payment'],
  creditcard: [
    'credit_card',
    'credit_debit',
    'credit-/debetkaarten_(eer)',
    'creditcard',
    'credit__debetkaarten__eer_',
  ],
};

const MOLLIE_ONLINE_METHODS = Object.keys(ONLINE_METHOD_SYNONYMS);

function canTakeMolliePayments(organization: ProcessorMethodSettings): boolean {
  const mollieMethods = organization.mollie_methods ?? {};
  return (
    Boolean(organization.mollie_profile_id) &&
    MOLLIE_ONLINE_METHODS.some((method) => mollieMethods[method] === 'activated')
  );
}

function inactiveMollieMethods(organization: ProcessorMethodSettings): string[] {
  if (!canTakeMolliePayments(organization)) {
    return MOLLIE_ONLINE_METHODS;
  }
  const mollieMethods = organization.mollie_methods ?? {};
  return MOLLIE_ONLINE_METHODS.filter(
    (method) => mollieMethods[method] !== undefined && mollieMethods[method] !== 'activated',
  );
}

function collapseToOnlineOption(providers: PaymentProviders): PaymentProviders {
  const collapsed: PaymentProviders = { ...providers };
  const hadOnlineMethod =
    isIdealEnabled(providers) || isBancontactEnabled(providers) || isCreditCardEnabled(providers);
  for (const keys of Object.values(ONLINE_METHOD_SYNONYMS)) {
    for (const key of keys) {
      collapsed[key] = false;
    }
  }
  collapsed.online = hadOnlineMethod || isOnlineEnabled(providers);
  return collapsed;
}

function restrictToActivatedMollieMethods(
  providers: PaymentProviders,
  organization: ProcessorMethodSettings,
): PaymentProviders {
  const filtered: PaymentProviders = { ...providers };
  for (const method of inactiveMollieMethods(organization)) {
    for (const key of ONLINE_METHOD_SYNONYMS[method]) {
      filtered[key] = false;
    }
  }
  return filtered;
}

// Stripe orgs get one generic online option (the connected account's Stripe
// payment method configuration decides what Checkout shows); Mollie orgs keep
// per-method choices limited to the activated ones.
export function filterMethodsForProcessor(
  providers: PaymentProviders | null | undefined,
  organization: ProcessorMethodSettings | null | undefined,
): PaymentProviders | null | undefined {
  if (!providers) {
    return providers;
  }
  if (organization?.payment_processor === 'mollie') {
    return restrictToActivatedMollieMethods(providers, organization);
  }
  if (organization?.payment_processor === 'stripe') {
    return collapseToOnlineOption(providers);
  }
  return providers;
}
