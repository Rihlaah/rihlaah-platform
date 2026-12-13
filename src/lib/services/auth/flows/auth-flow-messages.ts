/**
 * Card #587: the Dutch text of every answer the password and e-mail
 * functions can give. The backend sends a code (CONTRACT.md section 2), never
 * text; nothing the backend or GoTrue says is ever shown. One map, one place.
 */

export const GENERIC_FLOW_MESSAGE = 'Er is iets misgegaan. Probeer het later opnieuw.';
export const RATE_LIMITED_MESSAGE = 'Te veel pogingen. Probeer het over 15 minuten opnieuw.';
export const REAUTH_FAILED_MESSAGE = 'Het wachtwoord is onjuist.';
export const INVALID_EMAIL_MESSAGE = 'Vul een geldig e-mailadres in.';
export const SAME_PASSWORD_MESSAGE = 'Kies een ander wachtwoord dan je huidige.';
export const CAPTCHA_REQUIRED_MESSAGE =
  'Bevestig hieronder dat je een mens bent en probeer het opnieuw.';
export const CAPTCHA_FAILED_MESSAGE = 'De controle is niet gelukt. Probeer het opnieuw.';
export const NO_LOGIN_MESSAGE = 'Deze persoon heeft nog geen inlogaccount.';

const FLOW_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  invalid_request: GENERIC_FLOW_MESSAGE,
  weak_password: 'Dit wachtwoord voldoet niet aan de eisen. Kies een ander wachtwoord.',
  same_password: SAME_PASSWORD_MESSAGE,
  unauthorized: 'Je sessie is verlopen. Log opnieuw in en probeer het nog eens.',
  reauth_failed: REAUTH_FAILED_MESSAGE,
  forbidden: 'Je mag dit niet doen voor deze persoon.',
  origin_not_allowed: GENERIC_FLOW_MESSAGE,
  not_allowed_for_login: GENERIC_FLOW_MESSAGE,
  email_unavailable: GENERIC_FLOW_MESSAGE,
  email_in_use: GENERIC_FLOW_MESSAGE,
  no_login: NO_LOGIN_MESSAGE,
  token_not_usable: 'Deze link werkt niet meer. Vraag een nieuwe aan.',
  rate_limited: RATE_LIMITED_MESSAGE,
  captcha_required: CAPTCHA_REQUIRED_MESSAGE,
  captcha_failed: CAPTCHA_FAILED_MESSAGE,
  try_again: GENERIC_FLOW_MESSAGE,
  internal_error: GENERIC_FLOW_MESSAGE,
  network_error: GENERIC_FLOW_MESSAGE,
};

/** Dutch text for an error code; unknown or missing codes give the generic line. */
export function describeFlowError(
  errorCode: string | null,
  overrides: Readonly<Record<string, string>> = {},
): string {
  if (errorCode && Object.hasOwn(overrides, errorCode)) {
    return overrides[errorCode];
  }
  if (errorCode && Object.hasOwn(FLOW_ERROR_MESSAGES, errorCode)) {
    return FLOW_ERROR_MESSAGES[errorCode];
  }
  return GENERIC_FLOW_MESSAGE;
}

export type LinkTokenStatus = 'valid' | 'used' | 'expired' | 'revoked' | 'invalid';

const LINK_TOKEN_STATUSES: readonly string[] = ['valid', 'used', 'expired', 'revoked', 'invalid'];

/** Anything the backend sends that is not a known status counts as `invalid`. */
export function toLinkTokenStatus(value: unknown): LinkTokenStatus {
  return typeof value === 'string' && LINK_TOKEN_STATUSES.includes(value)
    ? (value as LinkTokenStatus)
    : 'invalid';
}

export type LinkKind = 'password-reset' | 'email-change' | 'email-change-cancel';

const UNUSABLE_LINK_MESSAGES: Readonly<
  Record<LinkKind, Readonly<Record<Exclude<LinkTokenStatus, 'valid'>, string>>>
> = {
  'password-reset': {
    used: 'Deze link is al gebruikt. Vraag een nieuwe link aan als je je wachtwoord opnieuw wilt instellen.',
    expired: 'Deze link is verlopen. Een link is 30 minuten geldig. Vraag een nieuwe link aan.',
    revoked:
      'Deze link is vervangen door een nieuwere link. Gebruik de nieuwste e-mail of vraag een nieuwe link aan.',
    invalid: 'Deze link is ongeldig. Vraag een nieuwe link aan.',
  },
  'email-change': {
    used: 'Deze link is al gebruikt. Je e-mailadres is al gewijzigd of de wijziging is ongedaan gemaakt.',
    expired:
      'Deze link is verlopen. Een link is 60 minuten geldig. Vraag de wijziging opnieuw aan via je profiel.',
    revoked:
      'Deze link is vervangen door een nieuwere link. Gebruik de nieuwste e-mail of vraag de wijziging opnieuw aan via je profiel.',
    invalid: 'Deze link is ongeldig. Vraag de wijziging opnieuw aan via je profiel.',
  },
  'email-change-cancel': {
    used: 'Deze link is al gebruikt. De wijziging van je e-mailadres is al ongedaan gemaakt.',
    expired:
      'Deze link is verlopen. Een herstellink is 7 dagen geldig. Neem contact op met je organisatie of met Rihlaah.',
    revoked: 'Deze link is niet meer geldig. Neem contact op met je organisatie of met Rihlaah.',
    invalid: 'Deze link is ongeldig. Neem contact op met je organisatie of met Rihlaah.',
  },
};

/** One explanation for a link that cannot be used; a valid status has none. */
export function describeUnusableLink(kind: LinkKind, status: LinkTokenStatus): string {
  return UNUSABLE_LINK_MESSAGES[kind][status === 'valid' ? 'invalid' : status];
}

export const LEGACY_RESET_LINK_MESSAGE =
  'Deze link is verlopen. Vraag een nieuwe link aan om je wachtwoord te herstellen.';
