import Stripe from 'stripe';

import {
  deriveStripeConnectionState,
  isStripeStatusStale,
  type StripeConnectionState,
} from '@/lib/services/payment/online-payment-availability';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { Organization } from '@/lib/types';

// The Stripe half of "is this organization ready to take online payments".
// The account.updated webhook keeps organizations.stripe_charges_enabled /
// stripe_details_submitted current; this check covers a missed webhook and
// organizations that were connected before the columns existed.

export interface StripeConnectionStatus {
  state: StripeConnectionState;
  chargesEnabled: boolean | null;
  detailsSubmitted: boolean | null;
}

type StoredStripeOrganization = Pick<
  Organization,
  'stripe_account_id' | 'stripe_charges_enabled' | 'stripe_details_submitted'
>;

function toStatus(organization: StoredStripeOrganization): StripeConnectionStatus {
  return {
    state: deriveStripeConnectionState(organization),
    chargesEnabled: organization.stripe_charges_enabled ?? null,
    detailsSubmitted: organization.stripe_details_submitted ?? null,
  };
}

async function loadStoredOrganization(organizationId: string): Promise<StoredStripeOrganization> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('*')
    .eq('id', organizationId)
    .single();
  if (error || !data) {
    throw new Error('stripe status: organization not found');
  }
  return data as StoredStripeOrganization;
}

async function retrieveLiveFlags(accountId: string): Promise<StoredStripeOrganization> {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? '', {
    apiVersion: '2026-07-29.dahlia',
  });
  const account = await stripe.accounts.retrieve(accountId);
  return {
    stripe_account_id: accountId,
    stripe_charges_enabled: account.charges_enabled,
    stripe_details_submitted: account.details_submitted,
  };
}

// A failed write must not hide the fresh answer from the organizer.
async function persistFlags(organizationId: string, live: StoredStripeOrganization) {
  const { error } = await getSupabaseAdmin()
    .from('organizations')
    .update({
      stripe_charges_enabled: live.stripe_charges_enabled,
      stripe_details_submitted: live.stripe_details_submitted,
      stripe_capabilities_updated_at: new Date().toISOString(),
    })
    .eq('id', organizationId);
  if (error) {
    console.error('[stripe-status] could not store the Stripe flags', error.code);
  }
}

export async function refreshStripeConnectionStatus(
  organizationId: string,
): Promise<StripeConnectionStatus> {
  const stored = await loadStoredOrganization(organizationId);
  if (!stored.stripe_account_id || !isStripeStatusStale(stored)) {
    return toStatus(stored);
  }
  const live = await retrieveLiveFlags(stored.stripe_account_id);
  await persistFlags(organizationId, live);
  return toStatus(live);
}
