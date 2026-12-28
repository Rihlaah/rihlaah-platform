import { createElement } from 'react';
import { headers } from 'next/headers';

import { isLanguageChoiceOffered } from '@/lib/i18n/server/language-choice';
import { resolveBookingNotFoundBranding } from '@/lib/services/booking/booking-not-found-context';
import { BOOKING_ORG_SLUG_HEADER } from '@/lib/services/booking/booking-org-slug-header';
import { resolveCustomNotFoundTemplate } from '@/components/booking/templates/TemplateRegistry';
import BookingNotFound from '@/components/public/BookingNotFound';

// Rendered with HTTP 404 when PublicBookingPage calls notFound(). An unknown
// trip of an existing active organization keeps that organization's branding,
// or its checkout template's custom 404 when one is registered (card #558).
// An unknown or inactive organization always gets the neutral Rihlaah page.
// A page that returns its own JSX would answer 200 (card #402).
export default async function BookingPageNotFound() {
  const requestHeaders = await headers();
  const { organization, branding, isActiveOrganization, checkoutTemplate, templateOrg } =
    await resolveBookingNotFoundBranding(requestHeaders.get(BOOKING_ORG_SLUG_HEADER));
  const CustomNotFound = isActiveOrganization
    ? resolveCustomNotFoundTemplate(checkoutTemplate)
    : null;
  if (CustomNotFound) {
    return createElement(CustomNotFound, { org: templateOrg });
  }
  return (
    <BookingNotFound
      organization={organization}
      branding={branding}
      showLanguageSwitcher={await isLanguageChoiceOffered()}
    />
  );
}
