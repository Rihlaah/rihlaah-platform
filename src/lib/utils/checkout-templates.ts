// Checkout template keys shared between the public booking page (component
// registry) and the organizer settings UI (template picker). Kept free of
// component imports so the dashboard bundle does not pull in template code.

export const BASIC_CHECKOUT_TEMPLATE = 'basic';

export interface CheckoutTemplateOption {
  value: string;
  label: string;
}

export const CHECKOUT_TEMPLATE_OPTIONS: CheckoutTemplateOption[] = [
  { value: BASIC_CHECKOUT_TEMPLATE, label: 'Standaard checkout' },
  { value: 'demo-travel', label: 'Demo Travel (custom)' },
  { value: 'demo-travels', label: 'Demo Travels (demotravel.nl)' },
];

export function checkoutTemplateLabel(value: string | null | undefined): string {
  const option = CHECKOUT_TEMPLATE_OPTIONS.find((candidate) => candidate.value === value);
  return option?.label ?? 'Standaard checkout';
}
