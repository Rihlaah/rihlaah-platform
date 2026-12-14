// Catalog keys for the organization status and support level of a plan. Card #703: the Dutch words
// stay those of `payment-labels.ts`; a test compares them. The keys are relative to
// ORGANIZATION_LABEL_NAMESPACE: every caller opens its translator with that constant, so the
// key and the namespace cannot drift apart again.

export const ORGANIZATION_LABEL_NAMESPACE = 'organization.page';

const ENTITY_STATUS_SLUGS: Record<string, string> = {
  active: 'active',
  inactive: 'inactive',
  pending: 'pending',
  invited: 'invited',
  expired: 'expired',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  trial: 'trial',
};

const SUPPORT_LEVEL_SLUGS: Record<string, string> = {
  none: 'none',
  email: 'email',
  email_support: 'email',
  priority: 'priority',
  priority_support: 'priority',
  phone: 'phone',
  phone_support: 'phone',
};

const UNKNOWN_KEY = 'entityStatus.unknown';

function normalise(value: string | null | undefined): string {
  return (value ?? '').toString().trim().toLowerCase();
}

export function entityStatusKey(value: string | null | undefined): string {
  const slug = ENTITY_STATUS_SLUGS[normalise(value)];
  return slug ? `entityStatus.${slug}` : UNKNOWN_KEY;
}

export function supportLevelKey(value: string | null | undefined): string {
  const slug = SUPPORT_LEVEL_SLUGS[normalise(value)];
  return slug ? `supportLevels.${slug}` : UNKNOWN_KEY;
}
