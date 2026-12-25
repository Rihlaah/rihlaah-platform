'use client';

import { useQuery } from '@tanstack/react-query';

import { deriveStripeConnectionState } from '@/lib/services/payment/online-payment-availability';
import { supabase } from '@/lib/supabase/client';

import type { StripeConnectionState } from '@/lib/services/payment/online-payment-availability';
import type { Organization } from '@/lib/types';

const STATUS_STALE_TIME_MS = 5 * 60_000;

type StripeStatusOrganization = Pick<
  Organization,
  | 'id'
  | 'payment_processor'
  | 'stripe_account_id'
  | 'stripe_charges_enabled'
  | 'stripe_details_submitted'
>;

async function fetchStripeStatus(
  organizationId: string,
): Promise<{ state: StripeConnectionState }> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const response = await fetch('/api/organizer/stripe-connect/status', {
    headers: {
      Authorization: `Bearer ${session?.access_token ?? ''}`,
      'X-Organization-Id': organizationId,
    },
  });
  if (!response.ok) {
    throw new Error('Stripe-status ophalen mislukt');
  }
  return (await response.json()) as { state: StripeConnectionState };
}

/**
 * Stripe connection state of an organization. Starts from the stored flags
 * and lets the server re-read them from Stripe when they are missing or old;
 * 'unknown' means the check is still running.
 */
export function useStripeConnectStatus(
  organization: StripeStatusOrganization | null | undefined,
): StripeConnectionState {
  const usesStripe =
    Boolean(organization?.stripe_account_id) && organization?.payment_processor !== 'mollie';
  const { data } = useQuery({
    queryKey: ['stripe-connect', 'status', organization?.id],
    queryFn: () => fetchStripeStatus(organization?.id ?? ''),
    enabled: usesStripe,
    staleTime: STATUS_STALE_TIME_MS,
  });
  if (!organization) {
    return 'unknown';
  }
  return data?.state ?? deriveStripeConnectionState(organization);
}
