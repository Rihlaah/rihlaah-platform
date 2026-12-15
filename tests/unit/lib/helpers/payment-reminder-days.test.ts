import { describe, expect, it } from 'vitest';

import {
  assertValidPaymentReminderDays,
  DEFAULT_PAYMENT_REMINDER_DAYS,
  isPaymentReminderDaysViolation,
  MAX_PAYMENT_REMINDER_DAYS,
  MIN_PAYMENT_REMINDER_DAYS,
  PAYMENT_REMINDER_DAYS_ERROR,
  paymentReminderDaysOrDefault,
  stepPaymentReminderDays,
  toSettingsWriteError,
  validatePaymentReminderDays,
} from '@/lib/helpers/payment-reminder-days';

const TEN_DAYS = 10;
const ONE_TOO_MANY = MAX_PAYMENT_REMINDER_DAYS + 1;
const ONE_TOO_FEW = MIN_PAYMENT_REMINDER_DAYS - 1;
const HALF_DAY = 2.5;

describe('validatePaymentReminderDays', () => {
  it.each([MIN_PAYMENT_REMINDER_DAYS, DEFAULT_PAYMENT_REMINDER_DAYS, MAX_PAYMENT_REMINDER_DAYS])(
    'accepts %s',
    (value) => {
      expect(validatePaymentReminderDays(value)).toBeNull();
    },
  );

  it.each([ONE_TOO_FEW, ONE_TOO_MANY, -1, HALF_DAY, Number.NaN, '21', null, undefined])(
    'rejects %s',
    (value) => {
      expect(validatePaymentReminderDays(value)).toBe(PAYMENT_REMINDER_DAYS_ERROR);
    },
  );
});

describe('stepPaymentReminderDays', () => {
  it('steps from the default when the value is null', () => {
    expect(stepPaymentReminderDays(null, 1)).toBe(DEFAULT_PAYMENT_REMINDER_DAYS + 1);
  });

  it('never goes below 1 or above 60', () => {
    expect(stepPaymentReminderDays(MIN_PAYMENT_REMINDER_DAYS, -1)).toBe(MIN_PAYMENT_REMINDER_DAYS);
    expect(stepPaymentReminderDays(MAX_PAYMENT_REMINDER_DAYS, 1)).toBe(MAX_PAYMENT_REMINDER_DAYS);
  });
});

describe('paymentReminderDaysOrDefault', () => {
  it('reads null and undefined as 21', () => {
    expect(paymentReminderDaysOrDefault(null)).toBe(DEFAULT_PAYMENT_REMINDER_DAYS);
    expect(paymentReminderDaysOrDefault(undefined)).toBe(DEFAULT_PAYMENT_REMINDER_DAYS);
    expect(paymentReminderDaysOrDefault(TEN_DAYS)).toBe(TEN_DAYS);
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
    expect(() => assertValidPaymentReminderDays(write(MIN_PAYMENT_REMINDER_DAYS))).not.toThrow();
    expect(() => assertValidPaymentReminderDays(write(MAX_PAYMENT_REMINDER_DAYS))).not.toThrow();
    expect(() => assertValidPaymentReminderDays(write(ONE_TOO_FEW))).toThrow(
      PAYMENT_REMINDER_DAYS_ERROR,
    );
    expect(() => assertValidPaymentReminderDays(write(ONE_TOO_MANY))).toThrow(
      PAYMENT_REMINDER_DAYS_ERROR,
    );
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

describe('PAYMENT_REMINDER_DAYS_ERROR', () => {
  it('is the Dutch text of the catalog', () => {
    expect(PAYMENT_REMINDER_DAYS_ERROR).toBe(
      'Betaalherinnering: kies een geheel aantal dagen tussen 1 en 60.',
    );
  });
});
