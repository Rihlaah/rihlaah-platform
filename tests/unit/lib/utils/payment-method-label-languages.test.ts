import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { formatPaymentMethod, resolveDisplayPaymentMethod } from '@/lib/utils/payment-method-label';
import { listEnabledPaymentMethodOptions } from '@/lib/utils/payment-method-options';

// Card #703: the payment method on the success and cancel pages in the visitor's
// language. Dutch is the default, so organizer statistics and custom templates
// keep their words.

describe('payment method labels', () => {
  it('stays Dutch without a translator', () => {
    expect(formatPaymentMethod('cash')).toBe('Contant betalen op kantoor');
    expect(formatPaymentMethod(null)).toBe('Onbekend');
    expect(resolveDisplayPaymentMethod({ payment_method: 'full', payment_provider: null })).toBe(
      'Volledig betaald',
    );
  });

  it('speaks English and Arabic', async () => {
    const english = await translatorFor('en', 'public.paymentMethods');
    const arabic = await translatorFor('ar', 'public.paymentMethods');
    expect(formatPaymentMethod('credit_card', english)).toBe('Credit card');
    expect(formatPaymentMethod('credit_card', arabic)).toBe('بطاقة ائتمان');
    expect(
      resolveDisplayPaymentMethod(
        { payment_method: 'full', payment_provider: null },
        'cash',
        arabic,
      ),
    ).toBe('الدفع نقدا في المكتب');
  });

  it('never translates the names of a payment product', async () => {
    const arabic = await translatorFor('ar', 'public.paymentMethods');
    expect(formatPaymentMethod('ideal', arabic)).toBe('iDEAL');
    expect(formatPaymentMethod('bancontact', arabic)).toBe('Bancontact');
  });

  it('shows an unknown stored value as typed', async () => {
    const english = await translatorFor('en', 'public.paymentMethods');
    expect(formatPaymentMethod('wire', english)).toBe('Wire');
  });

  it('lists the offered options in the given language', async () => {
    const english = await translatorFor('en', 'public.paymentMethods');
    const options = listEnabledPaymentMethodOptions(
      { online: true, contant_betaling: true },
      english,
    );
    expect(options.map((option) => option.label)).toEqual(['Pay online', 'Pay cash at the office']);
  });
});
