// Catalog keys (namespace `organization`, under `page.`) for the organization status and support
// level of a plan. Card #703: the Dutch words stay those of `payment-labels.ts`; a test compares them.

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

const UNKNOWN_KEY = 'page.entityStatus.unknown';

function normalise(value: string | null | undefined): string {
  return (value ?? '').toString().trim().toLowerCase();
}

export function entityStatusKey(value: string | null | undefined): string {
  const slug = ENTITY_STATUS_SLUGS[normalise(value)];
  return slug ? `page.entityStatus.${slug}` : UNKNOWN_KEY;
}

export function supportLevelKey(value: string | null | undefined): string {
  const slug = SUPPORT_LEVEL_SLUGS[normalise(value)];
  return slug ? `page.supportLevels.${slug}` : UNKNOWN_KEY;
}
