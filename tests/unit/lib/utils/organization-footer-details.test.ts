import { describe, expect, it } from 'vitest';

import { toOrganizationFooterDetails } from '@/lib/utils/organization-footer-details';

describe('toOrganizationFooterDetails', () => {
  it('maps the organization columns to template fields', () => {
    expect(
      toOrganizationFooterDetails({
        address: 'Herengracht 124',
        postal_code: '1015BT',
        city: 'Amsterdam',
        coc_number: '12345678',
        vat_number: 'NL001234567B01',
      }),
    ).toEqual({
      address: 'Herengracht 124',
      postalCode: '1015BT',
      city: 'Amsterdam',
      cocNumber: '12345678',
      vatNumber: 'NL001234567B01',
    });
  });

  it('turns missing and empty values into null', () => {
    const empty = { address: null, postalCode: null, city: null, cocNumber: null, vatNumber: null };
    expect(toOrganizationFooterDetails(null)).toEqual(empty);
    expect(toOrganizationFooterDetails({ address: '', city: undefined })).toEqual(empty);
  });
});
