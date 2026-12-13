import { WEAK_PASSWORD_FALLBACK_MESSAGE } from '@/lib/auth-policy/password-messages';
import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_REQUIRED_MESSAGE,
} from '@/lib/services/auth/flows/auth-flow-messages';

import type { ActivationErrorCode } from './activation-api';

// Dutch copy for every activation error_code (card #618). Shared by the
// /activeren page and the organizer's "Activatielink opnieuw versturen".

const GENERIC_ERROR = 'Er ging iets mis. Probeer het later opnieuw.';

const ACTIVATION_ERROR_MESSAGES: Record<ActivationErrorCode, string> = {
  invalid_request: 'Deze activatielink is onvolledig. Open de link uit je e-mail opnieuw.',
  method_not_allowed: GENERIC_ERROR,
  rate_limited: 'Te veel pogingen. Wacht 15 minuten en probeer het daarna opnieuw.',
  weak_password: WEAK_PASSWORD_FALLBACK_MESSAGE,
  token_not_usable: 'Deze activatielink kan niet meer worden gebruikt.',
  invalid_token: 'Deze activatielink is ongeldig.',
  token_still_valid:
    'Je huidige activatielink is nog geldig. Gebruik de link uit je meest recente e-mail.',
  already_activated: 'Dit account is al geactiveerd. Je kunt inloggen met je wachtwoord.',
  user_not_found: 'Deze gebruiker hoort niet bij je organisatie.',
  unauthorized: 'Je sessie is verlopen. Log opnieuw in en probeer het nog eens.',
  forbidden: 'Je hebt geen rechten om een activatielink te versturen.',
  send_failed: 'De e-mail kon niet worden verstuurd. Probeer het later opnieuw.',
  captcha_required: CAPTCHA_REQUIRED_MESSAGE,
  captcha_failed: CAPTCHA_FAILED_MESSAGE,
  try_again: GENERIC_ERROR,
  internal_error: GENERIC_ERROR,
  network_error: 'Geen verbinding met de server. Controleer je internetverbinding.',
};

export function activationErrorMessage(errorCode: ActivationErrorCode): string {
  return ACTIVATION_ERROR_MESSAGES[errorCode] ?? GENERIC_ERROR;
}
