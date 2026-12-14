import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import { describeAccountCreationRefusal } from '@/lib/services/auth/account-creation-message';
import { entityStatusKey, supportLevelKey } from '@/lib/utils/organization-labels';
import { entityStatusLabel, supportLevelLabel } from '@/lib/utils/payment-labels';

// Card #703: the Dutch words in the catalog are those of payment-labels.ts.

const translate = dutchText('organization');
const VALUES = [
  'active',
  'inactive',
  'pending',
  'invited',
  'expired',
  'cancelled',
  'canceled',
  'trial',
  'none',
  'email',
  'email_support',
  'priority',
  'priority_support',
  'phone',
  'phone_support',
  'bogus',
  null,
  ' ACTIVE ',
];

describe('organization labels', () => {
  it.each(VALUES)('gives the Dutch status of %s', (value) => {
    expect(translate(entityStatusKey(value))).toBe(entityStatusLabel(value));
  });

  it.each(VALUES)('gives the Dutch support level of %s', (value) => {
    expect(translate(supportLevelKey(value))).toBe(supportLevelLabel(value));
  });
});

describe('describeAccountCreationRefusal rate limit text', () => {
  const rateLimited = { status: 429, body: {} };

  it('keeps the Dutch text as the default', () => {
    expect(describeAccountCreationRefusal(rateLimited, 'x')).toBe(
      translate('page.errors.rateLimited'),
    );
  });

  it('uses the text of the caller', () => {
    expect(describeAccountCreationRefusal(rateLimited, 'x', 'Too many')).toBe('Too many');
  });
});
