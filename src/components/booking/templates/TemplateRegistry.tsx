import {
  BASIC_CHECKOUT_TEMPLATE,
  CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE,
  DEMO_TRAVEL_CHECKOUT_TEMPLATE,
  normalizeCheckoutTemplateKey,
} from '@/lib/utils/checkout-templates';
import { CELEBRITY_SKIN_ID, DEMO_TRAVEL_SKIN_ID } from '@/lib/utils/hajj-landing-styles';
import DemoTravelsBookingPage from '@/components/booking/templates-demo-travels/DemoTravelsBookingPage';
import DemoTravelsCancelPage from '@/components/booking/templates-demo-travels/DemoTravelsCancelPage';
import DemoTravelsNotFoundPage from '@/components/booking/templates-demo-travels/DemoTravelsNotFoundPage';
import DemoTravelsSuccessPage from '@/components/booking/templates-demo-travels/DemoTravelsSuccessPage';
import {
  DemoTravelHajjFooter,
  DemoTravelHajjHeader,
} from '@/components/hajj/demo-travel/DemoTravelHajjFrame';

import CelebrityHolidaysHadjBookingPage, {
  type CelebrityHolidaysHadjBookingPageProps,
} from './CelebrityHolidaysHadjBookingPage';
import CelebrityHolidaysHadjCancelPage, {
  type CelebrityHolidaysHadjCancelPageProps,
} from './CelebrityHolidaysHadjCancelPage';
import CelebrityHolidaysHadjFooter from './CelebrityHolidaysHadjFooter';
import CelebrityHolidaysHadjHeader from './CelebrityHolidaysHadjHeader';
import CelebrityHolidaysHadjNotFound from './CelebrityHolidaysHadjNotFound';
import CelebrityHolidaysHadjSuccess from './CelebrityHolidaysHadjSuccess';
import { CHH_COLORS, CHH_HAJJ_HERO_BAND, CHH_HAJJ_PHOTOS } from './CelebrityHolidaysHadjTheme';
import { metropolis } from './MetropolisFont';

import type { CelebrityHolidaysHadjOrgInfo } from './CelebrityHolidaysHadjHeader';
import type { HajjLandingPhotos } from '@/lib/types/hajj';
import type { HajjTheme } from '@/lib/utils/hajj-theme';
import type { ComponentType, CSSProperties } from 'react';

// Every custom checkout template implements the same props contract.
export type CustomCheckoutTemplateProps = CelebrityHolidaysHadjBookingPageProps;

// Brand info every template gets (shared by the booking, success and cancel
// contracts). Aliased so templates outside templates/ need not name a
// Celebrity Holidays Hadj (CelebrityHolidaysHadj*) type.
export type CustomTemplateOrgInfo = CelebrityHolidaysHadjOrgInfo;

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

// CelebrityHolidaysHadjSuccess accepts only { org } and ignores the rest: a component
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
// contract. CelebrityHolidaysHadjCancelPage ignores `booking`.
export type CustomCancelTemplateProps = CelebrityHolidaysHadjCancelPageProps & {
  booking: CustomTemplateBookingSummary;
};

// Card #558: the booking 404 (unknown trip of an active organization).
export interface CustomNotFoundTemplateProps {
  org: CustomTemplateOrgInfo;
}

// 'celebrity-holidays-hajj' is the Celebrity Holidays Hadj look; 'demo-travel' is the
// demotravel.nl Noor look (templates-demo-travels/).
const CUSTOM_CHECKOUT_TEMPLATES: Record<string, ComponentType<CustomCheckoutTemplateProps>> = {
  [CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE]: CelebrityHolidaysHadjBookingPage,
  [DEMO_TRAVEL_CHECKOUT_TEMPLATE]: DemoTravelsBookingPage,
};

const CUSTOM_SUCCESS_TEMPLATES: Record<string, ComponentType<CustomSuccessTemplateProps>> = {
  [CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE]: CelebrityHolidaysHadjSuccess,
  [DEMO_TRAVEL_CHECKOUT_TEMPLATE]: DemoTravelsSuccessPage,
};

const CUSTOM_CANCEL_TEMPLATES: Record<string, ComponentType<CustomCancelTemplateProps>> = {
  [CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE]: CelebrityHolidaysHadjCancelPage,
  [DEMO_TRAVEL_CHECKOUT_TEMPLATE]: DemoTravelsCancelPage,
};

const CUSTOM_NOT_FOUND_TEMPLATES: Record<string, ComponentType<CustomNotFoundTemplateProps>> = {
  [CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE]: CelebrityHolidaysHadjNotFound,
  [DEMO_TRAVEL_CHECKOUT_TEMPLATE]: DemoTravelsNotFoundPage,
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

// Card #683: the skin of the public Hajj pages (information page, guide,
// photo tool, registration). Organizations without an entry here get the
// generic shell built from their branding_* values.
export interface CustomHajjTemplate {
  // Value of data-hajj-skin on the page root; hajj-landing-styles.ts keys its overrides on it.
  skinId: string;
  fontClassName: string;
  // Classes of the box around the page content; the generic skin pulls it up over the header band,
  // as the booking page does.
  contentClassName: string;
  // Photos of the information page; the generic skin has none.
  photos: HajjLandingPhotos | null;
  // Cream band with a slanted edge behind the hero; the generic skin has none (its header band
  // runs behind the hero instead). The guide sits on the plain page, as the booking page does.
  heroBandStyle: CSSProperties | null;
  theme: HajjTheme;
  Header: ComponentType<{ org: CustomTemplateOrgInfo }>;
  Footer: ComponentType<{ org: CustomTemplateOrgInfo }>;
}

const CUSTOM_HAJJ_TEMPLATES: Record<string, CustomHajjTemplate> = {
  [CELEBRITY_HOLIDAYS_HAJJ_CHECKOUT_TEMPLATE]: {
    skinId: CELEBRITY_SKIN_ID,
    fontClassName: metropolis.className,
    contentClassName: '',
    photos: CHH_HAJJ_PHOTOS,
    heroBandStyle: CHH_HAJJ_HERO_BAND,
    theme: {
      '--hajj-accent': CHH_COLORS.gold,
      '--hajj-accent-dark': CHH_COLORS.goldDark,
      // White, as on the buttons of celebrityhajj.nl (measured). White on this gold is only 2:1.
      '--hajj-accent-text': CHH_COLORS.white,
      '--hajj-ink': CHH_COLORS.dark,
      '--hajj-ink-page': CHH_COLORS.dark,
      // Unused by the Celebrity header and footer, which paint their own bands.
      '--hajj-band': CHH_COLORS.creamPale,
      '--hajj-band-text': CHH_COLORS.dark,
      '--hajj-muted': CHH_COLORS.muted,
      '--hajj-page': CHH_COLORS.white,
      '--hajj-surface': CHH_COLORS.cream,
      '--hajj-surface-deep': CHH_COLORS.creamDeep,
      '--hajj-line': '#231F201A',
      '--hajj-check-idle': CHH_COLORS.checkIdle,
    },
    Header: CelebrityHolidaysHadjHeader,
    Footer: CelebrityHolidaysHadjFooter,
  },
};

// Card #763: the Demo Travel Hajj pages (the reverse-proxied page of "Demo Travel - Reverse Proxy").
// Noor colours, light only; the hero is its own component (DemoTravelHajjHero).
const DEMO_TRAVEL_HAJJ_TEMPLATE: CustomHajjTemplate = {
  skinId: DEMO_TRAVEL_SKIN_ID,
  fontClassName: '',
  contentClassName: '',
  photos: null,
  heroBandStyle: null,
  theme: {
    '--hajj-accent': '#b8933f',
    '--hajj-accent-dark': '#765c27',
    '--hajj-accent-text': '#10121f',
    '--hajj-ink': '#171b2e',
    '--hajj-ink-page': '#171b2e',
    '--hajj-band': '#171b2e',
    '--hajj-band-text': '#f6f1e8',
    '--hajj-muted': '#454d78',
    '--hajj-page': '#faf7f3',
    '--hajj-surface': '#ffffff',
    '--hajj-surface-deep': '#f1ebe0',
    '--hajj-line': 'rgb(23 27 46 / 0.14)',
    '--hajj-check-idle': '#a2aac6',
  },
  Header: DemoTravelHajjHeader,
  Footer: DemoTravelHajjFooter,
};

CUSTOM_HAJJ_TEMPLATES[DEMO_TRAVEL_CHECKOUT_TEMPLATE] = DEMO_TRAVEL_HAJJ_TEMPLATE;

export function resolveCustomHajjTemplate(
  templateKey: string | null | undefined,
): CustomHajjTemplate | null {
  const normalizedKey = normalizeCheckoutTemplateKey(templateKey);
  if (!normalizedKey || normalizedKey === BASIC_CHECKOUT_TEMPLATE) {
    return null;
  }
  return CUSTOM_HAJJ_TEMPLATES[normalizedKey] ?? null;
}
