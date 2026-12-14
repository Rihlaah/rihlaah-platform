import 'server-only';

import { cache } from 'react';

import { parsePublicPageContext, type PublicPageContext } from '@/lib/i18n/public-page-context';
import {
  findOrganizationLocaleByBooking,
  findOrganizationLocaleByCompletionToken,
  findOrganizationLocaleByPassportUpdateToken,
  findOrganizationLocaleByPayment,
  findOrganizationLocaleBySlug,
  type OrganizationLocale,
} from '@/lib/repositories/locale/organization-locale-repository';
import { fetchOrgPageSettings } from '@/lib/services/booking/fetch-org-page-settings';
import {
  rendersCustomCheckoutTemplate,
  rendersCustomHajjTemplate,
} from '@/lib/utils/checkout-templates';

// Card #703 (CONTRACT sections 1 and 4): what the request locale needs to know
// about the public page being rendered. One organisation read per request
// (React cache); the template comes from the shared 60 s page-settings cache
// the page itself reads too.

export interface PublicPageLocaleFacts {
  /** The page is an organisation (custom) template: always Dutch, LTR. */
  forceDutch: boolean;
  /** organizations.default_locale, for signed-out visitors. */
  organizationDefault: string | null;
}

const NO_FACTS: PublicPageLocaleFacts = { forceDutch: false, organizationDefault: null };

function findOrganization(context: PublicPageContext): Promise<OrganizationLocale | null> {
  switch (context.kind) {
    case 'booking-result':
      return findOrganizationLocaleByBooking(context.bookingId);
    case 'payment-page':
      return findOrganizationLocaleByPayment(context.paymentId);
    case 'completion-page':
      return findOrganizationLocaleByCompletionToken(context.token);
    case 'passport-update-page':
      return findOrganizationLocaleByPassportUpdateToken(context.token);
    default:
      return findOrganizationLocaleBySlug(context.organizationSlug);
  }
}

// The two token pages are Rihlaah's own default pages for every organisation,
// whatever checkout template it uses: they follow the visitor.
function isTokenPage(context: PublicPageContext): boolean {
  return context.kind === 'completion-page' || context.kind === 'passport-update-page';
}

// Mirrors the pages: a failed settings read renders the default template.
async function rendersCustomTemplate(
  context: PublicPageContext,
  organizationId: string,
): Promise<boolean> {
  if (isTokenPage(context)) {
    return false;
  }
  const settings = await fetchOrgPageSettings(organizationId);
  const templateKey = settings?.checkoutTemplate ?? null;
  return context.kind === 'hajj-page'
    ? rendersCustomHajjTemplate(templateKey)
    : rendersCustomCheckoutTemplate(templateKey);
}

async function readFacts(headerValue: string | null): Promise<PublicPageLocaleFacts> {
  const context = parsePublicPageContext(headerValue);
  if (!context) {
    return NO_FACTS;
  }
  const organization = await findOrganization(context);
  if (!organization) {
    return NO_FACTS;
  }
  return {
    forceDutch: await rendersCustomTemplate(context, organization.organizationId),
    organizationDefault: organization.defaultLocale,
  };
}

/** Takes the value of the PUBLIC_PAGE_CONTEXT_HEADER request header. */
export const readPublicPageLocaleFacts = cache(readFacts);
