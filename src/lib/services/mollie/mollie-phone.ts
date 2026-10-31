// Mollie only accepts phone numbers in E.164 (`+31612345678`), while the
// organiser's `users.mobile` is usually typed the Dutch way (`0612345678`).
// Returns null when no valid number can be derived.

const DUTCH_COUNTRY_CODE = '+31';
const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

function toInternationalPrefix(digits: string): string {
  if (digits.startsWith('+')) {
    return digits;
  }
  if (digits.startsWith('00')) {
    return `+${digits.slice(2)}`;
  }
  if (digits.startsWith('0')) {
    return `${DUTCH_COUNTRY_CODE}${digits.slice(1)}`;
  }
  return digits;
}

export function toMolliePhone(mobile: string): string | null {
  const compact = toInternationalPrefix(mobile.replace(/[\s().-]/g, ''));
  return E164_PATTERN.test(compact) ? compact : null;
}
