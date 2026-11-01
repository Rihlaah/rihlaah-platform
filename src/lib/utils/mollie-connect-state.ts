import type { MollieOnboardingStatus, Organization } from '@/lib/types';

// What the Mollie section on Mijn organisatie shows (setup guide Part 8).
// Pure, so it is shared by the component and its tests.

export type MollieConnectState =
  'not-connected' | 'disconnected' | 'needs-data' | 'in-review' | 'connected';

export interface MollieConnectView {
  connected: boolean;
  organizationName: string | null;
  organizationId?: string | null;
  profileId?: string | null;
  onboardingStatus: MollieOnboardingStatus | null;
  canReceivePayments: boolean;
  methods: Record<string, string>;
  disconnectedReason: string | null;
  dashboardUrl?: string | null;
}

export type MethodBadgeTone = 'active' | 'pending' | 'rejected' | 'inactive';

export const MOLLIE_METHOD_LABELS: Array<{ id: string; label: string }> = [
  { id: 'ideal', label: 'iDEAL | Wero' },
  { id: 'bancontact', label: 'Bancontact' },
  { id: 'creditcard', label: 'Creditcard' },
];

// The organiser's own "Ontkoppelen" is not a broken connection: the section
// simply goes back to "Niet gekoppeld".
const ORGANISER_DISCONNECT_REASON = 'organiser';

export function mollieViewFromOrganization(organization: Organization): MollieConnectView {
  return {
    connected: Boolean(organization.mollie_organization_id && organization.mollie_profile_id),
    organizationName: organization.mollie_organization_name ?? null,
    organizationId: organization.mollie_organization_id ?? null,
    profileId: organization.mollie_profile_id ?? null,
    onboardingStatus: organization.mollie_onboarding_status ?? null,
    canReceivePayments: organization.mollie_can_receive_payments === true,
    methods: organization.mollie_methods ?? {},
    disconnectedReason: organization.mollie_disconnected_reason ?? null,
  };
}

function connectedState(view: MollieConnectView): MollieConnectState {
  if (view.onboardingStatus === 'needs-data') {
    return 'needs-data';
  }
  if (view.onboardingStatus === 'completed' && view.canReceivePayments) {
    return 'connected';
  }
  return 'in-review';
}

export function deriveMollieConnectState(view: MollieConnectView): MollieConnectState {
  if (view.connected) {
    return connectedState(view);
  }
  const brokenByMollie =
    view.disconnectedReason !== null && view.disconnectedReason !== ORGANISER_DISCONNECT_REASON;
  return brokenByMollie ? 'disconnected' : 'not-connected';
}

export function methodBadgeTone(status: string | undefined): MethodBadgeTone {
  if (status === 'activated') {
    return 'active';
  }
  if (status === 'pending-boarding' || status === 'pending-review') {
    return 'pending';
  }
  return status === 'rejected' ? 'rejected' : 'inactive';
}
