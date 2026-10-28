'use client';

import Link from 'next/link';

import { STRIPE_NOT_READY_BANNER } from '@/lib/utils/stripe-connect-copy';
import { useOrganization } from '@/hooks/queries/useOrganizations';
import { useStripeConnectStatus } from '@/hooks/queries/useStripeConnectStatus';

const ORGANIZATION_PAGE = '/dashboard/organisator/mijn-organisatie';

/** Dashboard banner while a started Stripe onboarding cannot take payments yet. */
export default function StripeOnboardingBanner({
  organizationId,
}: {
  organizationId: string | null;
}) {
  const { data: organization } = useOrganization(organizationId);
  const state = useStripeConnectStatus(organization);
  if (state !== 'incomplete') {
    return null;
  }
  return (
    <div
      role="alert"
      data-testid="stripe-onboarding-banner"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-yellow-900"
    >
      <p className="font-medium">{STRIPE_NOT_READY_BANNER}</p>
      <Link href={ORGANIZATION_PAGE} className="font-medium underline">
        Naar Mijn organisatie
      </Link>
    </div>
  );
}
