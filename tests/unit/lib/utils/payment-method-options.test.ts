import { describe, expect, it } from 'vitest';

import {
  listEnabledPaymentMethodOptions,
  resolveSelectableProvider,
} from '@/lib/utils/payment-method-options';

describe('listEnabledPaymentMethodOptions', () => {
  it('lists only the enabled methods, accepting legacy config keys', () => {
    const options = listEnabledPaymentMethodOptions({ IDEAL: true, contant_betaling: true });

    expect(options).toEqual([
      { value: 'ideal', label: 'iDEAL' },
      { value: 'cash', label: 'Contant betalen op kantoor' },
    ]);
  });

  it('returns an empty list when nothing is enabled', () => {
    expect(listEnabledPaymentMethodOptions({})).toEqual([]);
  });
});

describe('resolveSelectableProvider', () => {
  const options = listEnabledPaymentMethodOptions({ ideal: true, bancontact: true });

  it('keeps the preferred provider when it is still offered', () => {
    expect(resolveSelectableProvider(options, 'bancontact')).toBe('bancontact');
  });

  it('falls back to the first offered provider', () => {
    expect(resolveSelectableProvider(options, 'creditcard')).toBe('ideal');
  });

  it('returns an empty string when nothing is offered', () => {
    expect(resolveSelectableProvider([], 'ideal')).toBe('');
  });
});
