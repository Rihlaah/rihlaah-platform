/**
 * What never leaves the platform: passwords, tokens, secrets, one-time codes and card data, at any
 * depth. Passport numbers and paths are NOT secrets here and stay.
 */
export const REDACTED = '[verwijderd]';

// Matched anywhere in the name, with separators removed (`api_key`, `API-Key`, `apiKey`).
const SENSITIVE_PART =
  /password|passwd|wachtwoord|token|secret|authorization|cookie|apikey|totp|mfacode|recoverycode|cardnumber/;
// Matched as a whole word only: `slot_price` and `shotPath` also contain "otp".
const SENSITIVE_WORD = /^(pwd|otp|mfa|cvc|cvv)$/;

const WORD_BOUNDARY = /[^a-zA-Z0-9]+|(?<=[a-z0-9])(?=[A-Z])/;
const JSON_MEMBER = /"([^"\\]{1,60})"(\s*:\s*)("(?:\\.|[^"\\])*"?|[^,}\]\s]+)/g;
const ASSIGNMENT = /([\w.[\]-]{1,60})=([^&#\s"']+)/g;

export function isSensitiveName(name: string): boolean {
  const words = name.split(WORD_BOUNDARY).map((word) => word.toLowerCase());
  return SENSITIVE_PART.test(words.join('')) || words.some((word) => SENSITIVE_WORD.test(word));
}

/** Secrets written inside free text: `?token=…`, `"password": "…"`. */
export function redactText(text: string): string {
  return text
    .replace(JSON_MEMBER, (match, name, colon) =>
      isSensitiveName(name) ? `"${name}"${colon}"${REDACTED}"` : match,
    )
    .replace(ASSIGNMENT, (match, name) => (isSensitiveName(name) ? `${name}=${REDACTED}` : match));
}

export function redactEntry(name: string, value: unknown): unknown {
  return isSensitiveName(name) ? REDACTED : redactValue(value);
}

export function redactValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return redactText(value);
  }
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }
  if (typeof value === 'object' && value !== null) {
    return redactEntries(Object.entries(value));
  }
  return value;
}

/** Name/value pairs as an object; a repeated name becomes a list. */
export function redactEntries(entries: Iterable<[string, unknown]>): Record<string, unknown> {
  const grouped = new Map<string, unknown[]>();
  for (const [name, value] of entries) {
    grouped.set(name, [...(grouped.get(name) ?? []), redactEntry(name, value)]);
  }
  return Object.fromEntries(
    [...grouped].map(([name, values]) => [name, values.length === 1 ? values[0] : values]),
  );
}
