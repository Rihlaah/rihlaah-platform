import { BASIC_CHECKOUT_TEMPLATE } from '@/lib/utils/checkout-templates';

import DemoTravelBookingPage, { type DemoTravelBookingPageProps } from './DemoTravelBookingPage';
import DemoTravelSuccess, { type DemoTravelSuccessProps } from './DemoTravelSuccess';

import type { ComponentType } from 'react';

// Every custom checkout template implements the same props contract.
export type CustomCheckoutTemplateProps = DemoTravelBookingPageProps;
export type CustomSuccessTemplateProps = DemoTravelSuccessProps;

const CUSTOM_CHECKOUT_TEMPLATES: Record<string, ComponentType<CustomCheckoutTemplateProps>> = {
  'demo-travel': DemoTravelBookingPage,
};

const CUSTOM_SUCCESS_TEMPLATES: Record<string, ComponentType<CustomSuccessTemplateProps>> = {
  'demo-travel': DemoTravelSuccess,
};

export const CUSTOM_CHECKOUT_TEMPLATE_KEYS = Object.keys(CUSTOM_CHECKOUT_TEMPLATES);

// Fail-open: a missing key, the basic key, or an unrecognized key all render
// the caller's default page instead of a custom template.
function resolveFromRegistry<T>(
  registry: Record<string, ComponentType<T>>,
  templateKey: string | null | undefined,
): ComponentType<T> | null {
  if (!templateKey || templateKey === BASIC_CHECKOUT_TEMPLATE) {
    return null;
  }
  return registry[templateKey] ?? null;
}

export function resolveCustomTemplate(
  templateKey: string | null | undefined,
): ComponentType<CustomCheckoutTemplateProps> | null {
  return resolveFromRegistry(CUSTOM_CHECKOUT_TEMPLATES, templateKey);
}

export function resolveCustomSuccessTemplate(
  templateKey: string | null | undefined,
): ComponentType<CustomSuccessTemplateProps> | null {
  return resolveFromRegistry(CUSTOM_SUCCESS_TEMPLATES, templateKey);
}
