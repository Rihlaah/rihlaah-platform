import { describe, expect, it } from 'vitest';

import { firstContactError, normalizePilgrimContactFields } from '@/lib/utils/pilgrim-contact';

describe('normalizePilgrimContactFields', () => {
  it('stores phones as E.164 and formats the postcode', () => {
    const { fields, errors } = normalizePilgrimContactFields({
      mobile: '06 12345678',
      country_code: 'NL',
      postal_code: '1234ab',
      emergency_contact_mobile: '+32 470 12 34 56',
    });
    expect(fields.mobile).toBe('+31612345678');
    expect(fields.emergency_contact_mobile).toBe('+32470123456');
    expect(fields.postal_code).toBe('1234 AB');
    expect(firstContactError(errors)).toBeNull();
  });

  it('refuses an invalid mobile with the Dutch message', () => {
    const { errors } = normalizePilgrimContactFields({ mobile: 'abc', country_code: 'NL' });
    expect(firstContactError(errors)).toBe(
      'Vul een geldig telefoonnummer in (bijvoorbeeld +31 6 12345678).',
    );
  });

  it('leaves absent and empty fields alone', () => {
    const { fields, errors } = normalizePilgrimContactFields({ postal_code: '' });
    expect(fields).toEqual({ postal_code: '' });
    expect(firstContactError(errors)).toBeNull();
    const empty = normalizePilgrimContactFields({ mobile: '', country_code: 'NL' });
    expect(empty.fields.mobile).toBe('');
    expect(firstContactError(empty.errors)).toBeNull();
  });
});
