import { describe, expect, it } from 'vitest';

import { normalizeCheckoutTemplateKey } from '@/lib/utils/checkout-templates';

// TEMPORARY: remove once no row holds 'celebrity-holidays-hadj' or 'demo-travels' any more.
describe('normalizeCheckoutTemplateKey', () => {
  it('keeps the demo-travel key: it is the Demo Travel template since the Noor restyle', () => {
    expect(normalizeCheckoutTemplateKey('demo-travel')).toBe('demo-travel');
  });

  it('maps the former demo-travels key to demo-travel', () => {
    expect(normalizeCheckoutTemplateKey('demo-travels')).toBe('demo-travel');
  });

  it('maps the legacy celebrity-holidays-hadj key to celebrity-holidays-hajj', () => {
    expect(normalizeCheckoutTemplateKey('celebrity-holidays-hadj')).toBe('celebrity-holidays-hajj');
  });

  it('leaves other keys and empty values untouched', () => {
    expect(normalizeCheckoutTemplateKey('celebrity-holidays-hajj')).toBe('celebrity-holidays-hajj');
    expect(normalizeCheckoutTemplateKey('basic')).toBe('basic');
    expect(normalizeCheckoutTemplateKey(null)).toBeNull();
    expect(normalizeCheckoutTemplateKey(undefined)).toBeUndefined();
  });
});
