// Checkout template keys of the public booking page (component registry).
// Kept free of component imports so non-booking bundles do not pull in
// template code. Card #576: an admin picks the template on the admin portal
// (rihlaah-admin src/lib/checkout-templates.ts lists the same keys, keep in
// sync); the organizer dashboard no longer shows it.

export const BASIC_CHECKOUT_TEMPLATE = 'basic';
export const DEMO_TRAVEL_CHECKOUT_TEMPLATE = 'demo-travel';
export const CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE = 'celebrity-holidays-hajj';

// Former keys of the Celebrity Holidays Hajj template. Rows in
// organization_booking_settings.checkout_template keep them until the backend
// migration has renamed them.
const LEGACY_CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATES: readonly string[] = [
  'celebrity-holidays-hadj',
];

// The Demo Travel template was called 'demo-travels' before its Noor restyle. The key 'demo-travel'
// itself used to be the Celebrity Holidays Hajj template; backend migration 20261031100000 renamed
// those rows on every environment, so the key is free for the Demo Travel template.
const LEGACY_DEMO_TRAVEL_CHECKOUT_TEMPLATE = 'demo-travels';

// Maps a stored template key to its current key.
// TEMPORARY: remove once no row holds 'celebrity-holidays-hadj' or 'demo-travels' any more.
export function normalizeCheckoutTemplateKey(
  value: string | null | undefined,
): string | null | undefined {
  if (value === LEGACY_DEMO_TRAVEL_CHECKOUT_TEMPLATE) {
    return DEMO_TRAVEL_CHECKOUT_TEMPLATE;
  }
  return value && LEGACY_CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATES.includes(value)
    ? CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE
    : value;
}

export function isCelebrityHajjTemplate(value: string | null | undefined): boolean {
  return normalizeCheckoutTemplateKey(value) === CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE;
}

export function isDemoTravelTemplate(value: string | null | undefined): boolean {
  return normalizeCheckoutTemplateKey(value) === DEMO_TRAVEL_CHECKOUT_TEMPLATE;
}

// Card #703: the keys whose public pages are an organisation's own template
// (components/booking/templates*/). Those pages are not translated, so the
// request locale must know them without importing a template component.
// TemplateRegistry's tests keep these lists equal to the registries.
const CUSTOM_CHECKOUT_TEMPLATE_KEYS: readonly string[] = [
  CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE,
  DEMO_TRAVEL_CHECKOUT_TEMPLATE,
];
// Card #763: the Demo Travel Hajj page is its own page as well (Dutch only, like the site).
const CUSTOM_HAJJ_TEMPLATE_KEYS: readonly string[] = [
  CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE,
  DEMO_TRAVEL_CHECKOUT_TEMPLATE,
];

/** The booking, success, cancel and not-found pages are the organisation's template. */
export function rendersCustomCheckoutTemplate(value: string | null | undefined): boolean {
  const key = normalizeCheckoutTemplateKey(value);
  return !!key && CUSTOM_CHECKOUT_TEMPLATE_KEYS.includes(key);
}

/** The public Hajj pages wear the organisation's template skin. */
export function rendersCustomHajjTemplate(value: string | null | undefined): boolean {
  const key = normalizeCheckoutTemplateKey(value);
  return !!key && CUSTOM_HAJJ_TEMPLATE_KEYS.includes(key);
}
