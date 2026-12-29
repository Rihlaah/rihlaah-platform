'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { isMollieOnboardingIncomplete } from '@/lib/services/payment/online-payment-availability';
import { useOrganization } from '@/hooks/queries/useOrganizations';
import { useStripeConnectStatus } from '@/hooks/queries/useStripeConnectStatus';

import type { Organization } from '@/lib/types';

const ORGANIZATION_PAGE = '/dashboard/organisator/mijn-organisatie';

function OnboardingAlert({ message, testId }: { message: string; testId: string }) {
  const translate = useTranslations('organization.payments.banner');
  return (
    <div
      role="alert"
      data-testid={testId}
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-yellow-900"
    >
      <p className="font-medium">{message}</p>
      <Link href={ORGANIZATION_PAGE} className="font-medium underline">
        {translate('goToOrganization')}
      </Link>
    </div>
  );
}

function StripeOnboardingBanner({ organization }: { organization: Organization }) {
  const translate = useTranslations('organization.payments.banner');
  const state = useStripeConnectStatus(organization);
  if (state !== 'incomplete') {
    return null;
  }
  return (
    <OnboardingAlert message={translate('stripeNotReady')} testId="stripe-onboarding-banner" />
  );
}

function MollieOnboardingBanner({ organization }: { organization: Organization }) {
  const translate = useTranslations('organization.payments.banner');
  if (!isMollieOnboardingIncomplete(organization)) {
    return null;
  }
  return (
    <OnboardingAlert message={translate('mollieNotReady')} testId="mollie-onboarding-banner" />
  );
}

/** Dashboard banner while the organization's payment processor cannot take payments yet. */
export default function PaymentOnboardingBanner({
  organizationId,
}: {
  organizationId: string | null;
}) {
  const { data: organization } = useOrganization(organizationId);
  if (!organization) {
    return null;
  }
  if (organization.payment_processor === 'mollie') {
    return <MollieOnboardingBanner organization={organization} />;
  }
  return <StripeOnboardingBanner organization={organization} />;
}
