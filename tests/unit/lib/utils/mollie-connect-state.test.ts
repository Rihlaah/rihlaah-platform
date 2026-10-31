import { describe, expect, it } from 'vitest';

import {
  deriveMollieConnectState,
  methodBadgeTone,
  mollieViewFromOrganization,
} from '@/lib/utils/mollie-connect-state';

import type { Organization } from '@/lib/types';
import type { MollieConnectView } from '@/lib/utils/mollie-connect-state';

const NOT_CONNECTED: MollieConnectView = {
  connected: false,
  organizationName: null,
  onboardingStatus: null,
  canReceivePayments: false,
  methods: {},
  disconnectedReason: null,
};

const CONNECTED: MollieConnectView = {
  ...NOT_CONNECTED,
  connected: true,
  organizationName: 'Umrah Travel BV',
};

describe('deriveMollieConnectState', () => {
  it('is not-connected without a connection', () => {
    expect(deriveMollieConnectState(NOT_CONNECTED)).toBe('not-connected');
  });

  it('is not-connected after the organiser disconnected', () => {
    expect(deriveMollieConnectState({ ...NOT_CONNECTED, disconnectedReason: 'organiser' })).toBe(
      'not-connected',
    );
  });

  it('is disconnected when Mollie revoked the token', () => {
    expect(
      deriveMollieConnectState({ ...NOT_CONNECTED, disconnectedReason: 'invalid_grant' }),
    ).toBe('disconnected');
  });

  it('is needs-data while Mollie needs information', () => {
    expect(deriveMollieConnectState({ ...CONNECTED, onboardingStatus: 'needs-data' })).toBe(
      'needs-data',
    );
  });

  it('is in-review while Mollie checks the data, or completed without payments', () => {
    expect(deriveMollieConnectState({ ...CONNECTED, onboardingStatus: 'in-review' })).toBe(
      'in-review',
    );
    expect(deriveMollieConnectState({ ...CONNECTED, onboardingStatus: 'completed' })).toBe(
      'in-review',
    );
  });

  it('is connected when completed and able to receive payments', () => {
    expect(
      deriveMollieConnectState({
        ...CONNECTED,
        onboardingStatus: 'completed',
        canReceivePayments: true,
      }),
    ).toBe('connected');
  });
});

describe('mollieViewFromOrganization', () => {
  it('reads the Mollie columns of the organization', () => {
    const organization = {
      mollie_organization_id: 'org_1',
      mollie_profile_id: 'pfl_1',
      mollie_organization_name: 'Umrah Travel BV',
      mollie_onboarding_status: 'completed',
      mollie_can_receive_payments: true,
      mollie_methods: { ideal: 'activated' },
      mollie_disconnected_reason: null,
    } as unknown as Organization;

    expect(mollieViewFromOrganization(organization)).toEqual({
      connected: true,
      organizationName: 'Umrah Travel BV',
      organizationId: 'org_1',
      profileId: 'pfl_1',
      onboardingStatus: 'completed',
      canReceivePayments: true,
      methods: { ideal: 'activated' },
      disconnectedReason: null,
    });
  });
});

describe('methodBadgeTone', () => {
  it.each([
    ['activated', 'active'],
    ['pending-review', 'pending'],
    ['pending-boarding', 'pending'],
    ['rejected', 'rejected'],
    ['inactive', 'inactive'],
    [undefined, 'inactive'],
  ])('maps %s to %s', (status, tone) => {
    expect(methodBadgeTone(status)).toBe(tone);
  });
});
