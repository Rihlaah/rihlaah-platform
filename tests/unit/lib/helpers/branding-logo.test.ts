import { describe, expect, it } from 'vitest';

import { resolveCurrentLogoUrl } from '@/lib/helpers/branding-logo';

describe('resolveCurrentLogoUrl', () => {
  it('falls back to the saved logo when the form has no logo change', () => {
    expect(resolveCurrentLogoUrl({}, { branding_logo_url: 'https://cdn/logo.png' })).toBe(
      'https://cdn/logo.png',
    );
  });

  it('prefers a newly uploaded logo', () => {
    expect(
      resolveCurrentLogoUrl(
        { branding_logo_url: 'https://cdn/new.png' },
        { branding_logo_url: 'https://cdn/old.png' },
      ),
    ).toBe('https://cdn/new.png');
  });

  it('returns null when the logo was removed in the form', () => {
    expect(
      resolveCurrentLogoUrl(
        { branding_logo_url: null },
        { branding_logo_url: 'https://cdn/old.png' },
      ),
    ).toBeNull();
  });

  it('returns null when nothing is saved and nothing is uploaded', () => {
    expect(resolveCurrentLogoUrl({}, null)).toBeNull();
  });
});
