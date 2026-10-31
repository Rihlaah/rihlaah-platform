// Checkout template keys of the public booking page (component registry).
// Kept free of component imports so non-booking bundles do not pull in
// template code. Card #576: an admin picks the template on the admin portal
// (rihlaah-admin src/lib/checkout-templates.ts lists the same keys, keep in
// sync); the organizer dashboard no longer shows it.

export const BASIC_CHECKOUT_TEMPLATE = 'basic';
export const CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE = 'celebrity-holidays-hadj';

// Former key of the Celebrity Holidays Hadj template. Rows in
// organization_booking_settings.checkout_template keep it until the backend
// migration has renamed them.
const LEGACY_CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE = 'demo-travel';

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
