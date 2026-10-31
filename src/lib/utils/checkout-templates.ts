// Checkout template keys shared between the public booking page (component
// registry) and the organizer settings UI (template picker). Kept free of
// component imports so the dashboard bundle does not pull in template code.

export const BASIC_CHECKOUT_TEMPLATE = 'basic';
export const CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE = 'celebrity-holidays-hadj';

// Former key of the Celebrity Holidays Hadj template. Rows in
// organization_booking_settings.checkout_template keep it until the backend
// migration has renamed them.
const LEGACY_CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE = 'demo-travel';

export interface CheckoutTemplateOption {
  value: string;
  label: string;
}

export const CHECKOUT_TEMPLATE_OPTIONS: CheckoutTemplateOption[] = [
  { value: BASIC_CHECKOUT_TEMPLATE, label: 'Standaard checkout' },
  {
    value: CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE,
    label: 'Celebrity Holidays Hadj (custom)',
  },
  { value: 'demo-travels', label: 'Demo Travels (demotravel.nl)' },
];

// Maps a stored template key to its current key.
// TEMPORARY: remove once the backend migration renaming 'demo-travel' to
// 'celebrity-holidays-hadj' has run on all envs.
export function normalizeCheckoutTemplateKey(
  value: string | null | undefined,
): string | null | undefined {
  return value === LEGACY_CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE
    ? CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE
    : value;
}

export function checkoutTemplateLabel(value: string | null | undefined): string {
  const normalizedValue = normalizeCheckoutTemplateKey(value);
  const option = CHECKOUT_TEMPLATE_OPTIONS.find((candidate) => candidate.value === normalizedValue);
  return option?.label ?? 'Standaard checkout';
}
