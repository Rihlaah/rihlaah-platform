import { describe, expect, it } from 'vitest';

import {
  BASIC_CHECKOUT_TEMPLATE,
  CHECKOUT_TEMPLATE_OPTIONS,
  checkoutTemplateLabel,
  normalizeCheckoutTemplateKey,
} from '@/lib/utils/checkout-templates';

describe('CHECKOUT_TEMPLATE_OPTIONS', () => {
  it('offers the basic, Celebrity Holidays Hadj and Demo Travels templates', () => {
    expect(CHECKOUT_TEMPLATE_OPTIONS).toEqual([
      { value: BASIC_CHECKOUT_TEMPLATE, label: 'Standaard checkout' },
      { value: 'celebrity-holidays-hadj', label: 'Celebrity Holidays Hadj (custom)' },
      { value: 'demo-travels', label: 'Demo Travels (demotravel.nl)' },
    ]);
  });
});

describe('checkoutTemplateLabel', () => {
  it('labels the Demo Travels template', () => {
    expect(checkoutTemplateLabel('demo-travels')).toBe('Demo Travels (demotravel.nl)');
  });

  it('labels the Celebrity Holidays Hadj template', () => {
    expect(checkoutTemplateLabel('celebrity-holidays-hadj')).toBe(
      'Celebrity Holidays Hadj (custom)',
    );
  });

  it('labels the legacy demo-travel key as Celebrity Holidays Hadj', () => {
    expect(checkoutTemplateLabel('demo-travel')).toBe('Celebrity Holidays Hadj (custom)');
  });

  it('falls back to the basic label for missing or unknown keys', () => {
    expect(checkoutTemplateLabel(null)).toBe('Standaard checkout');
    expect(checkoutTemplateLabel('nope')).toBe('Standaard checkout');
  });
});

// TEMPORARY: remove once the migration renaming 'demo-travel' has run on all envs.
describe('normalizeCheckoutTemplateKey', () => {
  it('maps the legacy demo-travel key to celebrity-holidays-hadj', () => {
    expect(normalizeCheckoutTemplateKey('demo-travel')).toBe('celebrity-holidays-hadj');
  });

  it('leaves the Demo Travels key, other keys and empty values untouched', () => {
    expect(normalizeCheckoutTemplateKey('demo-travels')).toBe('demo-travels');
    expect(normalizeCheckoutTemplateKey('celebrity-holidays-hadj')).toBe('celebrity-holidays-hadj');
    expect(normalizeCheckoutTemplateKey('basic')).toBe('basic');
    expect(normalizeCheckoutTemplateKey(null)).toBeNull();
    expect(normalizeCheckoutTemplateKey(undefined)).toBeUndefined();
  });
});
