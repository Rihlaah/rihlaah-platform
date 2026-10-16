import { describe, expect, it } from 'vitest';

import {
  BASIC_CHECKOUT_TEMPLATE,
  CHECKOUT_TEMPLATE_OPTIONS,
  checkoutTemplateLabel,
} from '@/lib/utils/checkout-templates';

describe('CHECKOUT_TEMPLATE_OPTIONS', () => {
  it('offers the basic, Celebrity Hajj and Demo Travels templates', () => {
    expect(CHECKOUT_TEMPLATE_OPTIONS).toEqual([
      { value: BASIC_CHECKOUT_TEMPLATE, label: 'Standaard checkout' },
      { value: 'demo-travel', label: 'Demo Travel (custom)' },
      { value: 'demo-travels', label: 'Demo Travels (demotravel.nl)' },
    ]);
  });
});

describe('checkoutTemplateLabel', () => {
  it('labels the Demo Travels template', () => {
    expect(checkoutTemplateLabel('demo-travels')).toBe('Demo Travels (demotravel.nl)');
  });

  it('keeps the Celebrity Hajj label for demo-travel', () => {
    expect(checkoutTemplateLabel('demo-travel')).toBe('Demo Travel (custom)');
  });

  it('falls back to the basic label for missing or unknown keys', () => {
    expect(checkoutTemplateLabel(null)).toBe('Standaard checkout');
    expect(checkoutTemplateLabel('nope')).toBe('Standaard checkout');
  });
});
