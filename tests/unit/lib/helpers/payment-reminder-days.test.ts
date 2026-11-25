import { describe, expect, it } from 'vitest';

import {
  assertValidPaymentReminderDays,
  DEFAULT_PAYMENT_REMINDER_DAYS,
  isPaymentReminderDaysViolation,
  PAYMENT_REMINDER_DAYS_ERROR,
  paymentReminderDaysOrDefault,
  stepPaymentReminderDays,
  toSettingsWriteError,
  validatePaymentReminderDays,
} from '@/lib/helpers/payment-reminder-days';

describe('validatePaymentReminderDays', () => {
  it.each([1, 21, 60])('accepts %s', (value) => {
    expect(validatePaymentReminderDays(value)).toBeNull();
  });

  it.each([0, 61, -1, 2.5, Number.NaN, '21', null, undefined])('rejects %s', (value) => {
    expect(validatePaymentReminderDays(value)).toBe(PAYMENT_REMINDER_DAYS_ERROR);
  });
});

describe('stepPaymentReminderDays', () => {
  it('steps from the default when the value is null', () => {
    expect(stepPaymentReminderDays(null, 1)).toBe(DEFAULT_PAYMENT_REMINDER_DAYS + 1);
  });

  it('never goes below 1 or above 60', () => {
    expect(stepPaymentReminderDays(1, -1)).toBe(1);
    expect(stepPaymentReminderDays(60, 1)).toBe(60);
  });
});

describe('paymentReminderDaysOrDefault', () => {
  it('reads null and undefined as 21', () => {
    expect(paymentReminderDaysOrDefault(null)).toBe(21);
    expect(paymentReminderDaysOrDefault(undefined)).toBe(21);
    expect(paymentReminderDaysOrDefault(10)).toBe(10);
  });
});

describe('isPaymentReminderDaysViolation', () => {
  it('recognises both CHECK constraints', () => {
    expect(
      isPaymentReminderDaysViolation(
        'new row for relation "trips" violates check constraint "trips_payment_reminder_days_check"',
      ),
    ).toBe(true);
    expect(isPaymentReminderDaysViolation('trip_settings_payment_reminder_days_check')).toBe(true);
    expect(isPaymentReminderDaysViolation('some other error')).toBe(false);
    expect(isPaymentReminderDaysViolation(undefined)).toBe(false);
  });
});

describe('assertValidPaymentReminderDays', () => {
  it('ignores writes without the field', () => {
    expect(() => assertValidPaymentReminderDays({ max_group_size: 10 })).not.toThrow();
  });

  it('accepts 1 and 60 and rejects 0 and 61 with the Dutch message', () => {
    const write = (value: unknown) => ({ payment_reminder_days_before_departure: value });
    expect(() => assertValidPaymentReminderDays(write(1))).not.toThrow();
    expect(() => assertValidPaymentReminderDays(write(60))).not.toThrow();
    expect(() => assertValidPaymentReminderDays(write(0))).toThrow(PAYMENT_REMINDER_DAYS_ERROR);
    expect(() => assertValidPaymentReminderDays(write(61))).toThrow(PAYMENT_REMINDER_DAYS_ERROR);
  });
});

describe('toSettingsWriteError', () => {
  it('maps the CHECK violation to the Dutch message', () => {
    expect(
      toSettingsWriteError('violates check constraint "trips_payment_reminder_days_check"'),
    ).toHaveProperty('message', PAYMENT_REMINDER_DAYS_ERROR);
  });

  it('keeps other database errors', () => {
    expect(toSettingsWriteError('boom')).toHaveProperty('message', 'Database error: boom');
  });
});
