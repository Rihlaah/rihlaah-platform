import { describe, expect, it } from 'vitest';

import { buildTripCreatedByText } from '@/lib/utils/trip-created-by';

describe('buildTripCreatedByText', () => {
  it('names the organization for an admin-created trip', () => {
    expect(buildTripCreatedByText(true, 'Reisbureau Noor')).toBe(
      'Aangemaakt door Rihlaah-beheer namens Reisbureau Noor',
    );
  });

  it('says nothing for a normal trip', () => {
    expect(buildTripCreatedByText(false, 'Reisbureau Noor')).toBeNull();
    expect(buildTripCreatedByText(null, 'Reisbureau Noor')).toBeNull();
    expect(buildTripCreatedByText(undefined, undefined)).toBeNull();
  });

  it('falls back while the organization name is loading', () => {
    expect(buildTripCreatedByText(true, undefined)).toBe(
      'Aangemaakt door Rihlaah-beheer namens de organisatie',
    );
  });
});
