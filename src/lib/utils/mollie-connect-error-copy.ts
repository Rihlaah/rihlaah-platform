// Dutch sentence per reason code that the Mollie OAuth callback puts on the
// redirect back to Mijn organisatie (`?mollie=error&reason=<code>`).

const MOLLIE_REASON_MESSAGES: Record<string, string> = {
  denied: 'Je hebt de koppeling in Mollie geweigerd.',
  state: 'De koppeling is verlopen of ongeldig. Probeer het opnieuw.',
  exchange: 'Mollie gaf geen toegang. Probeer het opnieuw.',
  no_profile:
    'Je Mollie-account heeft nog geen website-profiel. Dat heb je nodig om betalingen te ontvangen. Open het Mollie-dashboard en ga naar Instellingen > Website-profielen. Maak daar een profiel aan (een geldige website-URL is genoeg). Klik daarna opnieuw op "Koppel bestaand Mollie-account".',
  user: 'Log in met hetzelfde account waarmee je de koppeling startte.',
};

export const MOLLIE_CONNECT_FALLBACK_MESSAGE =
  'Koppelen met Mollie is mislukt. Probeer het opnieuw.';

export function describeMollieConnectReason(reason: string | null): string {
  if (reason && Object.hasOwn(MOLLIE_REASON_MESSAGES, reason)) {
    return MOLLIE_REASON_MESSAGES[reason]!;
  }
  return MOLLIE_CONNECT_FALLBACK_MESSAGE;
}

/** Catalog key (namespace `organization`, under `payments.mollie.reasons`) for a reason code. */
export function mollieConnectReasonKey(reason: string | null): string {
  const known = reason && Object.hasOwn(MOLLIE_REASON_MESSAGES, reason);
  return `payments.mollie.reasons.${known ? reason : 'fallback'}`;
}

export const MOLLIE_NOT_READY_BANNER =
  'Je kunt nog geen online betalingen ontvangen. Rond je Mollie-koppeling af.';
