import {
  BASIC_CHECKOUT_TEMPLATE,
  CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE,
  normalizeCheckoutTemplateKey,
} from '@/lib/utils/checkout-templates';
import DemoTravelsBookingPage from '@/components/booking/templates-demo-travels/DemoTravelsBookingPage';
import DemoTravelsCancelPage from '@/components/booking/templates-demo-travels/DemoTravelsCancelPage';
import DemoTravelsNotFoundPage from '@/components/booking/templates-demo-travels/DemoTravelsNotFoundPage';
import DemoTravelsSuccessPage from '@/components/booking/templates-demo-travels/DemoTravelsSuccessPage';

import DemoTravelBookingPage, { type DemoTravelBookingPageProps } from './DemoTravelBookingPage';
import DemoTravelCancelPage, { type DemoTravelCancelPageProps } from './DemoTravelCancelPage';
import DemoTravelNotFound from './DemoTravelNotFound';
import DemoTravelSuccess from './DemoTravelSuccess';

import type { DemoTravelOrgInfo } from './DemoTravelHeader';
import type { ComponentType } from 'react';

// Every custom checkout template implements the same props contract.
export type CustomCheckoutTemplateProps = DemoTravelBookingPageProps;

// Brand info every template gets (shared by the booking, success and cancel
// contracts). Aliased so templates outside templates/ need not name a
// Celebrity Hajj (DemoTravel*) type.
export type CustomTemplateOrgInfo = DemoTravelOrgInfo;

// The booking overview (Boekingsoverzicht) a success or cancel template may
// render. Amounts are in euros; labels are already Dutch display strings.
export interface CustomTemplateBookingSummary {
  bookingNumber: string;
  tripName: string;
  dateRange: string;
  travelersCount: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentMethodLabel: string;
}

// DemoTravelSuccess accepts only { org } and ignores the rest: a component
// taking fewer props stays assignable to ComponentType<this>.
export interface CustomSuccessTemplateProps {
  org: CustomTemplateOrgInfo;
  returnLink: string;
  // Cash bookings are received, not paid (card #445): the template must not
  // thank for a payment.
  isCashBooking: boolean;
  booking: CustomTemplateBookingSummary;
}
// Card #270: the booking-failed (/booking/cancel) page's custom template
// contract. DemoTravelCancelPage ignores `booking`.
export type CustomCancelTemplateProps = DemoTravelCancelPageProps & {
  booking: CustomTemplateBookingSummary;
};

// Card #558: the booking 404 (unknown trip of an active organization).
export interface CustomNotFoundTemplateProps {
  org: CustomTemplateOrgInfo;
}

// 'celebrity-holidays-hadj' is the Celebrity Holidays Hadj look; 'demo-travels' is the
// demotravel.nl look (templates-demo-travels/).
const CUSTOM_CHECKOUT_TEMPLATES: Record<string, ComponentType<CustomCheckoutTemplateProps>> = {
  [CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE]: DemoTravelBookingPage,
  'demo-travels': DemoTravelsBookingPage,
};

const CUSTOM_SUCCESS_TEMPLATES: Record<string, ComponentType<CustomSuccessTemplateProps>> = {
  [CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE]: DemoTravelSuccess,
  'demo-travels': DemoTravelsSuccessPage,
};

const CUSTOM_CANCEL_TEMPLATES: Record<string, ComponentType<CustomCancelTemplateProps>> = {
  [CELEBRITY_HOLIDAYS_HADJ_CHECKOUT_TEMPLATE]: DemoTravelCancelPage,
  'demo-travels': DemoTravelsCancelPage,
};

const CUSTOM_NOT_FOUND_TEMPLATES: Record<string, ComponentType<CustomNotFoundTemplateProps>> = {
  'demo-travel': DemoTravelNotFound,
  'demo-travels': DemoTravelsNotFoundPage,
};

export const CUSTOM_CHECKOUT_TEMPLATE_KEYS = Object.keys(CUSTOM_CHECKOUT_TEMPLATES);

// Fail-open: a missing key, the basic key, or an unrecognized key all render
// the caller's default page instead of a custom template.
function resolveFromRegistry<T>(
  registry: Record<string, ComponentType<T>>,
  templateKey: string | null | undefined,
): ComponentType<T> | null {
  const normalizedKey = normalizeCheckoutTemplateKey(templateKey);
  if (!normalizedKey || normalizedKey === BASIC_CHECKOUT_TEMPLATE) {
    return null;
  }
  return registry[normalizedKey] ?? null;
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

export function resolveCustomCancelTemplate(
  templateKey: string | null | undefined,
): ComponentType<CustomCancelTemplateProps> | null {
  return resolveFromRegistry(CUSTOM_CANCEL_TEMPLATES, templateKey);
}

export function resolveCustomNotFoundTemplate(
  templateKey: string | null | undefined,
): ComponentType<CustomNotFoundTemplateProps> | null {
  return resolveFromRegistry(CUSTOM_NOT_FOUND_TEMPLATES, templateKey);
}
