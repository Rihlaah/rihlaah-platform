import { describe, expect, it } from 'vitest';

import { normalizeCheckoutTemplateKey } from '@/lib/utils/checkout-templates';

// TEMPORARY: remove once the migration renaming 'demo-travel' and 'celebrity-holidays-hadj' has run on all envs.
describe('normalizeCheckoutTemplateKey', () => {
  it('maps the legacy demo-travel key to celebrity-holidays-hajj', () => {
    expect(normalizeCheckoutTemplateKey('demo-travel')).toBe('celebrity-holidays-hajj');
  });

  it('maps the legacy celebrity-holidays-hadj key to celebrity-holidays-hajj', () => {
    expect(normalizeCheckoutTemplateKey('celebrity-holidays-hadj')).toBe('celebrity-holidays-hajj');
  });

  it('leaves the Demo Travels key, other keys and empty values untouched', () => {
    expect(normalizeCheckoutTemplateKey('demo-travels')).toBe('demo-travels');
    expect(normalizeCheckoutTemplateKey('celebrity-holidays-hajj')).toBe('celebrity-holidays-hajj');
    expect(normalizeCheckoutTemplateKey('basic')).toBe('basic');
    expect(normalizeCheckoutTemplateKey(null)).toBeNull();
    expect(normalizeCheckoutTemplateKey(undefined)).toBeUndefined();
  });
});
