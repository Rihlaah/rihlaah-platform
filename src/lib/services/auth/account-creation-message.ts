// Card #587: what the organizer reads when /api/organisatoren or /api/pilgrims
// refuses. Only the refusals the server marks with a code are shown
// as sent; everything else ("Invalid request data", "Unauthorized", database
// text) becomes one fixed Dutch line.

const HTTP_TOO_MANY_REQUESTS = 429;
const RATE_LIMITED_MESSAGE = 'Te veel pogingen. Probeer het over 15 minuten opnieuw.';
const SHOWN_REFUSAL_CODES: readonly string[] = [
  'ORGANIZER_LIMIT_REACHED',
  'DUPLICATE_IN_ORGANIZATION',
  'APP_DISABLED',
];

export interface AccountCreationRefusal {
  status: number;
  body: { code?: unknown; error?: unknown };
}

export function describeAccountCreationRefusal(
  refusal: AccountCreationRefusal,
  fallback: string,
  rateLimitedMessage: string = RATE_LIMITED_MESSAGE,
): string {
  const { status, body } = refusal;
  if (status === HTTP_TOO_MANY_REQUESTS) {
    return rateLimitedMessage;
  }
  const known = typeof body.code === 'string' && SHOWN_REFUSAL_CODES.includes(body.code);
  return known && typeof body.error === 'string' ? body.error : fallback;
}
