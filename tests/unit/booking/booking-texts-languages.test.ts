import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import {
  BookingCreateRefusal,
  formatEuroCents,
  priceConfirmationFor,
} from '@/lib/utils/booking-price-confirmation';

import {
  validateBookingForm,
  type ValidationFields,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingValidation';

// Card #703: the validation messages, the price confirmation and the discount
// answer of the default booking page in English and Arabic. The Dutch text is
// covered by the existing tests of each module.

let rpcAnswer: { data: unknown; error: { message: string } | null };
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ rpc: async () => rpcAnswer }),
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

const NEW_TOTAL_CENTS = 140000;
const PAGE_TOTALS = { withDiscountCents: 135000, withoutDiscountCents: 150000 };

function fields(overrides: Partial<ValidationFields> = {}): ValidationFields {
  return {
    aanhef: '',
    first_name: '',
    last_name: '',
    address: '',
    postal_code: '',
    city: '',
    land: '',
    date_of_birth: '',
    phone: '',
    emailadres: '',
    termsAccepted: false,
    ...overrides,
  };
}

function refusal(code: string, discountCode: string | null = 'ZOMER10') {
  return new BookingCreateRefusal({
    message: 'server copy',
    code,
    newTotalCents: NEW_TOTAL_CENTS,
    discountCode,
  });
}

describe('booking form validation in English and Arabic', () => {
  it('names every empty required field in English', async () => {
    const errors = validateBookingForm(fields(), await translatorFor('en', 'public.booking'));

    expect(errors.first_name).toBe('First name is required');
    expect(errors.postal_code).toBe('Postal code is required');
    expect(errors.emailadres).toBe('Email address is required');
    expect(errors.terms).toBe('You must agree to the terms and conditions');
  });

  it('names every empty required field in Arabic', async () => {
    const errors = validateBookingForm(fields(), await translatorFor('ar', 'public.booking'));

    expect(errors.first_name).toBe('الاسم الأول مطلوب');
    expect(errors.city).toBe('المدينة مطلوب');
    expect(errors.terms).toBe('يجب الموافقة على الشروط والأحكام العامة');
  });

  it('translates the postcode, phone and e-mail refusals', async () => {
    const translate = await translatorFor('en', 'public.booking');
    const errors = validateBookingForm(
      fields({ land: 'Nederland', postal_code: '12345', phone: 'abc', emailadres: 'x@y' }),
      translate,
    );

    expect(errors.postal_code).toBe('The postal code must have the format 1234 AB (Netherlands)');
    expect(errors.phone).toBe('Enter a valid phone number (for example +31 6 12345678).');
    expect(errors.emailadres).toBe('Invalid email address format');
  });

  it('keeps Dutch without a translator', () => {
    expect(validateBookingForm(fields()).first_name).toBe('Voornaam is verplicht');
  });
});

describe('price confirmation in English and Arabic', () => {
  it('writes a changed price with the amount in the language', async () => {
    const translate = await translatorFor('en', 'public.booking');
    const confirmation = priceConfirmationFor(refusal('PRICE_CHANGED'), PAGE_TOTALS, {
      locale: 'en',
      translate,
    });

    expect(confirmation?.message).toBe(
      'The price of this trip has changed. The new total is € 1,400.00. ' +
        'Please check your booking and confirm again.',
    );
  });

  it('keeps the new total left-to-right inside the Arabic sentence', async () => {
    const translate = await translatorFor('ar', 'public.booking');
    const confirmation = priceConfirmationFor(refusal('DISCOUNT_EXPIRED'), PAGE_TOTALS, {
      locale: 'ar',
      translate,
    });

    expect(confirmation?.message).toContain('رمز الخصم');
    expect(confirmation?.message).toContain(
      `\u2068${formatEuroCents(NEW_TOTAL_CENTS, 'ar')}\u2069`,
    );
    expect(confirmation?.message).toContain('\u2068ZOMER10\u2069');
  });

  it('names the removed code only when the server sent one', async () => {
    const translate = await translatorFor('en', 'public.booking');
    const confirmation = priceConfirmationFor(refusal('DISCOUNT_INVALID', null), PAGE_TOTALS, {
      locale: 'en',
      translate,
    });

    expect(confirmation?.message).toBe(
      'The discount code is no longer valid. The new total is € 1,400.00.',
    );
  });
});

describe('discount answer in English and Arabic', () => {
  beforeEach(() => {
    rpcAnswer = {
      data: [{ discount_code_id: 'dc-1', discount_amount_cents: 15000, code: 'ZOMER10' }],
      error: null,
    };
  });

  async function validate(language: 'en' | 'ar') {
    const { validateDiscountCode } =
      await import('@/lib/services/discount/discount-validation-orchestrator');
    return validateDiscountCode(
      {
        code: 'zomer10',
        organizationId: 'org-1',
        tripId: 'trip-1',
        totalAmount: 1500,
        paxCount: 1,
      },
      { locale: language, translate: await translatorFor(language) },
    );
  }

  it('words the applied discount in English', async () => {
    expect((await validate('en')).message).toBe('Discount applied: -€150.00');
  });

  it('keeps the sign in front of the amount of the applied discount in Arabic', async () => {
    const message = (await validate('ar')).message;
    expect(message).toMatch(/^تم تطبيق الخصم: \u2066-\u2068\u200f150\.00\u00a0€\u2069\u2069$/);
  });

  it('words the refusal of a code in Arabic', async () => {
    rpcAnswer = { data: null, error: { message: 'DISCOUNT_EXPIRED' } };

    const result = await validate('ar');

    expect(result).toMatchObject({ success: false, refusal: 'DISCOUNT_EXPIRED' });
    expect(result.message).toMatch(/[؀-ۿ]/);
  });
});
