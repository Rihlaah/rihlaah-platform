import { BASIC_CHECKOUT_TEMPLATE } from '@/lib/utils/checkout-templates';

import DemoTravelBookingPage, { type DemoTravelBookingPageProps } from './DemoTravelBookingPage';

import type { ComponentType } from 'react';

// Every custom checkout template implements the same props contract.
export type CustomCheckoutTemplateProps = DemoTravelBookingPageProps;

const CUSTOM_CHECKOUT_TEMPLATES: Record<string, ComponentType<CustomCheckoutTemplateProps>> = {
  'demo-travel': DemoTravelBookingPage,
};

export const CUSTOM_CHECKOUT_TEMPLATE_KEYS = Object.keys(CUSTOM_CHECKOUT_TEMPLATES);

export function resolveCustomTemplate(
  templateKey: string | null | undefined,
): ComponentType<CustomCheckoutTemplateProps> | null {
  if (!templateKey || templateKey === BASIC_CHECKOUT_TEMPLATE) {
    return null;
  }
  return CUSTOM_CHECKOUT_TEMPLATES[templateKey] ?? null;
}
