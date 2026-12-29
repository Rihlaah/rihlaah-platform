import { cache } from 'react';
import { Roboto } from 'next/font/google';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { isLanguageChoiceOffered } from '@/lib/i18n/server/language-choice';
import { fetchOrgFavicon } from '@/lib/services/booking/fetch-org-favicon';
import { fetchPaymentStatus } from '@/lib/services/payment/payment-status-client';
import { resolveReturnDecision, returnPollerTargets } from '@/lib/services/payment/return-decision';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';
import ReturnPoller from '@/components/public/ReturnPoller';

import type {
  OrganizationRecord,
  OrgSettingsRecord,
} from '@/app/(public)/booking/cancel/BookingCancelPage';
import type { ReturnTargets } from '@/lib/services/payment/return-decision';
import type { Metadata } from 'next';

import {
  extractBranding,
  fetchOrganization,
  fetchOrgSettings,
} from '@/app/(public)/booking/cancel/BookingCancelPage';

// Processor-neutral landing page after an online payment (card #309). Mollie
// sends the customer here for every outcome, so the page asks the backend
// payment-status function (which pulls from Mollie when the webhook is late)
// and forwards to the success or cancel page — or waits while it is pending
// and, if it is still open after polling, offers the booking status link.

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PageProps {
  searchParams: Promise<{
    booking_id?: string;
    payment_id?: string;
  }>;
}

export interface ReturnParams {
  bookingId: string;
  paymentId?: string;
}

interface ReturnContext {
  organization: OrganizationRecord;
  orgSettings: OrgSettingsRecord | null;
  faviconUrl: string | null;
}

function isUuid(value: string | undefined): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

// booking_id is required; payment_id is optional (payment-status can look up
// the latest payment of the booking), but a malformed one is rejected.
export function parseReturnParams(params: {
  booking_id?: string;
  payment_id?: string;
}): ReturnParams | null {
  if (!isUuid(params.booking_id)) {
    return null;
  }
  if (params.payment_id === undefined) {
    return { bookingId: params.booking_id };
  }
  return isUuid(params.payment_id)
    ? { bookingId: params.booking_id, paymentId: params.payment_id }
    : null;
}

async function fetchBookingOrganizationId(bookingId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('bookings')
    .select('organization_id')
    .eq('id', bookingId)
    .maybeSingle();
  return (data as { organization_id: string } | null)?.organization_id ?? null;
}

async function loadReturnContext(bookingId: string): Promise<ReturnContext | null> {
  const organizationId = await fetchBookingOrganizationId(bookingId);
  if (!organizationId) {
    return null;
  }
  const [organization, orgSettings, faviconUrl] = await Promise.all([
    fetchOrganization(organizationId),
    fetchOrgSettings(organizationId),
    fetchOrgFavicon(organizationId),
  ]);
  return organization ? { organization, orgSettings, faviconUrl } : null;
}

// Shared by generateMetadata and the page body: one set of queries per request.
const fetchReturnContext = cache(loadReturnContext);

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const returnParams = parseReturnParams(await searchParams);
  if (!returnParams) {
    return {};
  }
  const context = await fetchReturnContext(returnParams.bookingId);
  const title = buildBookingPageTitle(null, context?.organization.company_name);
  return { ...(title ? { title } : {}), ...orgFaviconMetadata(context?.faviconUrl) };
}

function NotFoundView({ showLanguageSwitcher }: { showLanguageSwitcher: boolean }) {
  return (
    <BookingNotFound
      organization={DEFAULT_ORG_INFO}
      branding={DEFAULT_BRANDING}
      showLanguageSwitcher={showLanguageSwitcher}
    />
  );
}

export default async function BookingReturnPage({ searchParams }: PageProps) {
  const returnParams = parseReturnParams(await searchParams);
  const showLanguageSwitcher = await isLanguageChoiceOffered();
  if (!returnParams) {
    return <NotFoundView showLanguageSwitcher={showLanguageSwitcher} />;
  }

  const context = await fetchReturnContext(returnParams.bookingId);
  if (!context) {
    return <NotFoundView showLanguageSwitcher={showLanguageSwitcher} />;
  }

  const { bookingId, paymentId } = returnParams;
  const result = await fetchPaymentStatus(paymentId ? { paymentId } : { bookingId });
  const decision = resolveReturnDecision({
    result,
    bookingId,
    paymentId,
    host: (await headers()).get('host'),
    orgSlug: context.organization.slug,
  });

  if (decision.kind === 'redirect') {
    redirect(decision.target);
  }
  if (decision.kind === 'not_found') {
    return <NotFoundView showLanguageSwitcher={showLanguageSwitcher} />;
  }
  return (
    <ProcessingView
      context={context}
      params={returnParams}
      targets={decision.targets}
      showLanguageSwitcher={showLanguageSwitcher}
    />
  );
}

interface ProcessingViewProps {
  context: ReturnContext;
  params: ReturnParams;
  targets: ReturnTargets;
  showLanguageSwitcher: boolean;
}

function ProcessingView({ context, params, targets, showLanguageSwitcher }: ProcessingViewProps) {
  const translate = useTranslations('public.notices.processing');
  const { organization, orgSettings } = context;
  const branding = extractBranding(orgSettings);

  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: branding.buttonColor,
          branding_header_background_color: branding.headerBackgroundColor,
          branding_background_color: branding.backgroundColor,
          branding_logo_url: branding.logoUrl,
        }}
        organization={{
          company_name: organization.company_name || '',
          email: organization.email || null,
          phone: organization.phone || null,
        }}
        maxWidth="max-w-2xl"
        showLanguageSwitcher={showLanguageSwitcher}
      >
        <div className="p-12 text-center" style={{ backgroundColor: branding.secondaryColor }}>
          <h1 className="mb-4 text-2xl font-bold text-gray-800">{translate('title')}</h1>
          <p className="mb-8 text-gray-700">{translate('body')}</p>
          <ReturnPoller
            paymentId={params.paymentId}
            bookingId={params.bookingId}
            {...returnPollerTargets(targets)}
            contact={{ email: organization.email, phone: organization.phone }}
          />
        </div>
      </PublicPageLayout>
    </div>
  );
}
