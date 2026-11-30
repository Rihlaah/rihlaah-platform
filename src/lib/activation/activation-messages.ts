import type { ActivationErrorCode } from './activation-api';

// Dutch copy for every activation error_code (card #618). Shared by the
// /activeren page and the organizer's "Activatielink opnieuw versturen".

/** Production GoTrue requires 12 characters; the backend's own floor is lower. */
export const ACTIVATION_PASSWORD_MIN_LENGTH = 12;
/** bcrypt, and so GoTrue, ignores everything past 72 bytes. */
export const ACTIVATION_PASSWORD_MAX_BYTES = 72;

export const PASSWORD_RULE_TEXT = `Minimaal ${ACTIVATION_PASSWORD_MIN_LENGTH} tekens.`;

const GENERIC_ERROR = 'Er ging iets mis. Probeer het later opnieuw.';

const ACTIVATION_ERROR_MESSAGES: Record<ActivationErrorCode, string> = {
  invalid_request: 'Deze activatielink is onvolledig. Open de link uit je e-mail opnieuw.',
  method_not_allowed: GENERIC_ERROR,
  rate_limited: 'Te veel pogingen. Wacht 15 minuten en probeer het daarna opnieuw.',
  weak_password: `Dit wachtwoord wordt niet geaccepteerd. Kies een sterker wachtwoord van minimaal ${ACTIVATION_PASSWORD_MIN_LENGTH} tekens.`,
  token_not_usable: 'Deze activatielink kan niet meer worden gebruikt.',
  invalid_token: 'Deze activatielink is ongeldig.',
  token_still_valid:
    'Je huidige activatielink is nog geldig. Gebruik de link uit je meest recente e-mail.',
  already_activated: 'Dit account is al geactiveerd. Je kunt inloggen met je wachtwoord.',
  user_not_found: 'Deze gebruiker hoort niet bij je organisatie.',
  unauthorized: 'Je sessie is verlopen. Log opnieuw in en probeer het nog eens.',
  forbidden: 'Je hebt geen rechten om een activatielink te versturen.',
  send_failed: 'De e-mail kon niet worden verstuurd. Probeer het later opnieuw.',
  internal_error: GENERIC_ERROR,
  network_error: 'Geen verbinding met de server. Controleer je internetverbinding.',
};

export function activationErrorMessage(errorCode: ActivationErrorCode): string {
  return ACTIVATION_ERROR_MESSAGES[errorCode] ?? GENERIC_ERROR;
}

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/** The form's own check before anything is sent; null when the input is fine. */
export function validateActivationPassword(password: string, confirmation: string): string | null {
  if (password.length < ACTIVATION_PASSWORD_MIN_LENGTH) {
    return `Je wachtwoord moet minimaal ${ACTIVATION_PASSWORD_MIN_LENGTH} tekens hebben.`;
  }
  if (utf8ByteLength(password) > ACTIVATION_PASSWORD_MAX_BYTES) {
    return 'Je wachtwoord is te lang. Kies een korter wachtwoord.';
  }
  if (password !== confirmation) {
    return 'De wachtwoorden komen niet overeen.';
  }
  return null;
}
