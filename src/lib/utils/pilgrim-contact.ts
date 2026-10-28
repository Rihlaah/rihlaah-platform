import { INVALID_PHONE_MESSAGE, parsePhoneNumber } from '@/lib/utils/phone';
import { normalizePostalCode } from '@/lib/utils/postal-code';

export interface PilgrimContactFields {
  mobile?: string | null;
  country_code?: string | null;
  postal_code?: string | null;
  emergency_contact_mobile?: string | null;
}

export interface PilgrimContactFieldErrors {
  mobile?: string;
  emergency_contact_mobile?: string;
}

function normalizePhoneField(
  value: string | null | undefined,
  countryCode: string | null | undefined,
): { value: string | null | undefined; error?: string } {
  if (!value || !value.trim()) {
    return { value };
  }
  const parsed = parsePhoneNumber(value, countryCode);
  return parsed.isValid ? { value: parsed.e164 } : { value, error: INVALID_PHONE_MESSAGE };
}

/**
 * Phones become E.164 and the postcode is formatted. Only the fields present
 * in `fields` are touched, so a partial edit does not blank the others.
 */
export function normalizePilgrimContactFields<T extends PilgrimContactFields>(
  fields: T,
): { fields: T; errors: PilgrimContactFieldErrors } {
  const errors: PilgrimContactFieldErrors = {};
  const result: T = { ...fields };
  if ('mobile' in fields) {
    const mobile = normalizePhoneField(fields.mobile, fields.country_code);
    result.mobile = mobile.value;
    errors.mobile = mobile.error;
  }
  if ('emergency_contact_mobile' in fields) {
    const emergency = normalizePhoneField(fields.emergency_contact_mobile, fields.country_code);
    result.emergency_contact_mobile = emergency.value;
    errors.emergency_contact_mobile = emergency.error;
  }
  if (fields.postal_code) {
    result.postal_code = normalizePostalCode(fields.postal_code);
  }
  return { fields: result, errors };
}

export function firstContactError(errors: PilgrimContactFieldErrors): string | null {
  return errors.mobile ?? errors.emergency_contact_mobile ?? null;
}
