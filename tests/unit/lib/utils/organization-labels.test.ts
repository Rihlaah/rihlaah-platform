import { describe, expect, it } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import arMessages from '@/lib/i18n/messages/ar/organization.json';
import enMessages from '@/lib/i18n/messages/en/organization.json';
import nlMessages from '@/lib/i18n/messages/nl/organization.json';
import { describeAccountCreationRefusal } from '@/lib/services/auth/account-creation-message';
import {
  entityStatusKey,
  ORGANIZATION_LABEL_NAMESPACE,
  supportLevelKey,
} from '@/lib/utils/organization-labels';
import { entityStatusLabel, supportLevelLabel } from '@/lib/utils/payment-labels';

// Card #703: the Dutch words in the catalog are those of payment-labels.ts.

const translate = dutchText(ORGANIZATION_LABEL_NAMESPACE);
const translateOrganization = dutchText('organization');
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
      translateOrganization('page.errors.rateLimited'),
    );
  });

  it('uses the text of the caller', () => {
    expect(describeAccountCreationRefusal(rateLimited, 'x', 'Too many')).toBe('Too many');
  });
});

describe('organization label keys resolve in every language', () => {
  // The catalog files are named after the first part of the namespace.
  const NAMESPACE_PARTS = ORGANIZATION_LABEL_NAMESPACE.split('.').slice(1);

  function lookup(tree: unknown, key: string): unknown {
    return [...NAMESPACE_PARTS, ...key.split('.')].reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      tree,
    );
  }

  it.each([nlMessages, enMessages, arMessages])('finds every key in the catalog', (tree) => {
    const keys = VALUES.flatMap((value) => [entityStatusKey(value), supportLevelKey(value)]);

    for (const key of keys) {
      expect(typeof lookup(tree, key), key).toBe('string');
    }
  });
});
