import { dutchText } from '@/lib/i18n/dutch-text';
import { INVALID_PHONE_MESSAGE, resolveCountryCode, validatePhoneNumber } from '@/lib/utils/phone';
import {
  BELGIAN_POSTAL_CODE_MESSAGE,
  DUTCH_POSTAL_CODE_MESSAGE,
  normalizePostalCode,
  validatePostalCodeForCountry,
} from '@/lib/utils/postal-code';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the messages come from `public.booking`. `translate` is that
// namespace's translator; without one the Dutch text is returned (custom
// templates and plain callers).
const dutchBooking = dutchText('public.booking');

export interface ValidationFields {
  aanhef: string;
  first_name: string;
  last_name: string;
  address: string;
  postal_code: string;
  city: string;
  land: string;
  date_of_birth: string;
  phone: string;
  emailadres: string;
  termsAccepted: boolean;
}

const REQUIRED_FIELD_RULES: Array<{
  key: keyof ValidationFields;
  labelKey: string;
  useTrim?: boolean;
}> = [
  { key: 'aanhef', labelKey: 'salutation' },
  { key: 'first_name', labelKey: 'firstName', useTrim: true },
  { key: 'last_name', labelKey: 'lastName', useTrim: true },
  { key: 'address', labelKey: 'address', useTrim: true },
  { key: 'postal_code', labelKey: 'postalCode', useTrim: true },
  { key: 'city', labelKey: 'city', useTrim: true },
  { key: 'land', labelKey: 'country', useTrim: true },
  { key: 'date_of_birth', labelKey: 'dateOfBirth' },
  { key: 'phone', labelKey: 'phone', useTrim: true },
  { key: 'emailadres', labelKey: 'email', useTrim: true },
];

// The plain helpers answer in Dutch; these are the catalog keys of their texts.
const HELPER_MESSAGE_KEYS: Record<string, string> = {
  [DUTCH_POSTAL_CODE_MESSAGE]: 'validation.postalCodeNl',
  [BELGIAN_POSTAL_CODE_MESSAGE]: 'validation.postalCodeBe',
  [INVALID_PHONE_MESSAGE]: 'validation.invalidPhone',
};

function translateHelperMessage(message: string, translate: Translate): string {
  const key = Object.hasOwn(HELPER_MESSAGE_KEYS, message)
    ? HELPER_MESSAGE_KEYS[message]
    : undefined;
  return key ? translate(key) : message;
}

function isFieldEmpty(value: string | boolean, useTrim?: boolean): boolean {
  if (typeof value === 'boolean') {
    return !value;
  }
  return useTrim ? !value.trim() : !value;
}

function validateRequiredFields(
  fields: ValidationFields,
  translate: Translate,
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const rule of REQUIRED_FIELD_RULES) {
    if (isFieldEmpty(fields[rule.key], rule.useTrim)) {
      errors[rule.key] = translate('validation.required', {
        field: translate(`form.fields.${rule.labelKey}`),
      });
    }
  }

  return errors;
}

export function validatePostalCode(
  postal_code: string,
  land: string,
  translate: Translate = dutchBooking,
): string | null {
  const message = validatePostalCodeForCountry(postal_code, land);
  return message ? translateHelperMessage(message, translate) : null;
}

export { normalizePostalCode };

function validateEmailFormat(emailadres: string, translate: Translate): string | null {
  if (!emailadres.trim()) {
    return null;
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(emailadres.trim())) {
    return translate('validation.invalidEmail');
  }
  return null;
}

export function validateBookingForm(
  fields: ValidationFields,
  translate: Translate = dutchBooking,
): Record<string, string> {
  const errors = validateRequiredFields(fields, translate);

  if (fields.postal_code.trim() && fields.land.trim()) {
    const postalCodeError = validatePostalCode(fields.postal_code, fields.land, translate);
    if (postalCodeError) {
      errors.postal_code = postalCodeError;
    }
  }

  if (fields.phone.trim()) {
    const phoneError = validatePhoneNumber(fields.phone, resolveCountryCode(fields.land));
    if (phoneError) {
      errors.phone = translateHelperMessage(phoneError, translate);
    }
  }

  const emailError = validateEmailFormat(fields.emailadres, translate);
  if (emailError) {
    errors.emailadres = emailError;
  }

  if (!fields.termsAccepted) {
    errors.terms = translate('validation.termsRequired');
  }

  return errors;
}
