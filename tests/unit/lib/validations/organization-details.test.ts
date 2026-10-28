import { describe, expect, it } from 'vitest';

import {
  INVALID_EMAIL_MESSAGE,
  validateOrganizationEmails,
} from '@/lib/validations/organization-details';

describe('validateOrganizationEmails', () => {
  it('accepts valid e-mail addresses', () => {
    expect(
      validateOrganizationEmails({ email: 'info@voorbeeld.nl', billing_email: 'a@b.nl' }),
    ).toEqual({});
  });

  it('refuses an invalid main e-mail address', () => {
    expect(validateOrganizationEmails({ email: 'geen-email' })).toEqual({
      email: INVALID_EMAIL_MESSAGE,
    });
  });

  it('refuses an empty main e-mail address', () => {
    expect(validateOrganizationEmails({ email: '  ' })).toEqual({ email: INVALID_EMAIL_MESSAGE });
  });

  it('allows empty optional contact and billing e-mail addresses', () => {
    expect(
      validateOrganizationEmails({
        email: 'info@voorbeeld.nl',
        contact_email: '',
        billing_email: undefined,
      }),
    ).toEqual({});
  });

  it('refuses an invalid contact or billing e-mail address when filled', () => {
    expect(
      validateOrganizationEmails({
        email: 'info@voorbeeld.nl',
        contact_email: 'x',
        billing_email: 'y@',
      }),
    ).toEqual({ contact_email: INVALID_EMAIL_MESSAGE, billing_email: INVALID_EMAIL_MESSAGE });
  });

  it('uses the Dutch message', () => {
    expect(INVALID_EMAIL_MESSAGE).toBe('Voer een geldig e-mailadres in');
  });
});
