import { dutchText } from '@/lib/i18n/dutch-text';

// Card #608: days before departure the automatic payment reminder is sent.
// The organization default lives on trip_settings, the per-trip value on
// trips; both are checked 1–60 in the database too.

export const DEFAULT_PAYMENT_REMINDER_DAYS = 21;
export const MIN_PAYMENT_REMINDER_DAYS = 1;
export const MAX_PAYMENT_REMINDER_DAYS = 60;

export const PAYMENT_REMINDER_DAYS_FIELD = 'payment_reminder_days_before_departure';

// Card #703: the Dutch text is the nl catalog's; the screens compare an error with
// it and show the message of the active language (trips.settings.paymentReminderInvalid).
export const PAYMENT_REMINDER_DAYS_ERROR = dutchText('trips.settings')('paymentReminderInvalid');

// The CHECK constraints of migration 20261125075206 (backend).
const CHECK_CONSTRAINT_PATTERN = /payment_reminder_days_check/;

/** Returns the Dutch error message for an invalid value, or null when it is valid. */
export function validatePaymentReminderDays(value: unknown): string | null {
  const isValid =
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_PAYMENT_REMINDER_DAYS &&
    value <= MAX_PAYMENT_REMINDER_DAYS;
  return isValid ? null : PAYMENT_REMINDER_DAYS_ERROR;
}

/** The stepper value: NULL reads as the default 21. */
export function paymentReminderDaysOrDefault(value: number | null | undefined): number {
  return value ?? DEFAULT_PAYMENT_REMINDER_DAYS;
}

/** One stepper click, kept inside 1–60. */
export function stepPaymentReminderDays(current: number | null | undefined, delta: number) {
  const next = paymentReminderDaysOrDefault(current) + delta;
  return Math.max(MIN_PAYMENT_REMINDER_DAYS, Math.min(MAX_PAYMENT_REMINDER_DAYS, next));
}

/** True when a database error is the 1–60 CHECK on the payment reminder column. */
export function isPaymentReminderDaysViolation(message: string | undefined): boolean {
  return CHECK_CONSTRAINT_PATTERN.test(message ?? '');
}

/** Throws the Dutch message when a settings write carries an invalid value. */
export function assertValidPaymentReminderDays(settings: object): void {
  if (!(PAYMENT_REMINDER_DAYS_FIELD in settings)) {
    return;
  }
  const value = (settings as Record<string, unknown>)[PAYMENT_REMINDER_DAYS_FIELD];
  const message = validatePaymentReminderDays(value);
  if (message) {
    throw new Error(message);
  }
}

/** The error a failed settings write raises: the Dutch message for the 1–60 CHECK. */
export function toSettingsWriteError(message: string): Error {
  return new Error(
    isPaymentReminderDaysViolation(message)
      ? PAYMENT_REMINDER_DAYS_ERROR
      : `Database error: ${message}`,
  );
}
