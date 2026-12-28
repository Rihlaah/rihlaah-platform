'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  deriveMollieConnectState,
  methodBadgeTone,
  MOLLIE_METHOD_LABELS,
  mollieViewFromOrganization,
} from '@/lib/utils/mollie-connect-state';
import { mollieDashboardUrl } from '@/lib/utils/mollie-dashboard-url';

import type { Organization } from '@/lib/types';
import type {
  MethodBadgeTone,
  MollieConnectState,
  MollieConnectView,
} from '@/lib/utils/mollie-connect-state';

// The "Mollie" block on Mijn organisatie (plan v3 §4 Card 11, setup guide
// Part 8): connect an existing account, follow onboarding,
// activate the pilot methods, and disconnect.

const API_BASE = '/api/organizer/mollie-connect';
const PRIMARY_BUTTON =
  'rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50';
const DANGER_BUTTON =
  'rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50';

type MollieAction = 'authorize' | 'activate' | 'refresh' | 'disconnect';

export interface MollieConnectSectionProps {
  organization: Organization;
  accessTokenProvider: () => Promise<string | null>;
  onChanged: () => void;
  /** Sentence for a failed connect attempt (from the OAuth callback redirect), in the reader's language. */
  connectError?: string | null;
}

async function callMollieConnect<T>(
  path: string,
  method: 'GET' | 'POST',
  access: { accessToken: string; organizationId: string; genericError: string },
): Promise<T> {
  const { accessToken, organizationId, genericError } = access;
  const response = await fetch(`${API_BASE}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, 'X-Organization-Id': organizationId },
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? genericError);
  }
  return body;
}

const STATUS_STYLES: Record<MollieConnectState, string> = {
  'not-connected': 'bg-gray-50 text-gray-700',
  disconnected: 'bg-red-50 text-red-700',
  'needs-data': 'bg-yellow-50 text-yellow-800',
  'in-review': 'bg-blue-50 text-blue-700',
  connected: 'bg-green-50 text-green-700',
};

const STATUS_KEYS: Record<MollieConnectState, string> = {
  'not-connected': 'status.notConnected',
  disconnected: 'status.disconnected',
  'needs-data': 'status.needsData',
  'in-review': 'status.inReview',
  connected: 'status.connected',
};

function MollieStatusBanner({ view }: { view: MollieConnectView }) {
  const translate = useTranslations('organization.payments.mollie');
  const state = deriveMollieConnectState(view);
  return (
    <div className={`rounded-lg p-4 ${STATUS_STYLES[state]}`} data-testid="mollie-status">
      <p className="font-medium">{translate(STATUS_KEYS[state])}</p>
      {state === 'needs-data' && (
        <a
          href={mollieDashboardUrl({
            organizationId: view.organizationId,
            profileId: view.profileId,
            fallbackUrl: view.dashboardUrl,
          })}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-sm underline"
        >
          {translate('dashboardLink')}
        </a>
      )}
    </div>
  );
}

function MollieConnectFailure(props: { message: string; busy: boolean; onRetry: () => void }) {
  const translate = useTranslations('organization.payments.mollie');
  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-lg bg-red-50 p-4 text-red-700"
      role="alert"
      data-testid="mollie-connect-error"
    >
      <p className="font-medium">{props.message}</p>
      <button
        type="button"
        className={SECONDARY_BUTTON}
        disabled={props.busy}
        onClick={props.onRetry}
      >
        {translate('reconnect')}
      </button>
    </div>
  );
}

function MollieActionError({ message }: { message: string }) {
  return (
    <div
      className="rounded-lg bg-red-50 p-4 text-red-700"
      role="alert"
      data-testid="mollie-action-error"
    >
      <p className="font-medium">{message}</p>
    </div>
  );
}

function MollieAccountDetails({ view }: { view: MollieConnectView }) {
  const translate = useTranslations('organization.payments.mollie');
  const name = view.organizationName ?? translate('accountFallback');
  return (
    <div className="text-sm text-gray-700" data-testid="mollie-account">
      <p>{translate('linkedWith', { name })}</p>
      {view.profileId && (
        <p className="text-gray-500">{translate('profileId', { id: view.profileId })}</p>
      )}
    </div>
  );
}

const BADGE_STYLES: Record<MethodBadgeTone, string> = {
  active: 'bg-green-100 text-green-800',
  pending: 'bg-yellow-100 text-yellow-800',
  rejected: 'bg-red-100 text-red-800',
  inactive: 'bg-gray-100 text-gray-600',
};

function MollieMethodBadges({ methods }: { methods: Record<string, string> }) {
  const translate = useTranslations('organization.payments.mollie');
  return (
    <ul className="flex flex-wrap gap-2" aria-label={translate('methodsLabel')}>
      {MOLLIE_METHOD_LABELS.map(({ id }) => {
        const tone = methodBadgeTone(methods[id]);
        return (
          <li key={id} className={`rounded-full px-3 py-1 text-sm ${BADGE_STYLES[tone]}`}>
            {translate('methodStatus', {
              method: translate(`methods.${id}`),
              status: translate(`badge.${tone}`),
            })}
          </li>
        );
      })}
    </ul>
  );
}

interface ActionButtonsProps {
  busy: MollieAction | null;
  run: (action: MollieAction) => void;
}

function MollieConnectButtons({ busy, run }: ActionButtonsProps) {
  const translate = useTranslations('organization.payments.mollie.actions');
  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        className={PRIMARY_BUTTON}
        disabled={busy !== null}
        onClick={() => run('authorize')}
      >
        {busy === 'authorize' ? translate('connecting') : translate('connect')}
      </button>
    </div>
  );
}

function MollieConnectedActions({ busy, run }: ActionButtonsProps) {
  const translate = useTranslations('organization.payments.mollie.actions');
  const [confirming, setConfirming] = useState(false);
  const onDisconnect = () => (confirming ? run('disconnect') : setConfirming(true));
  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        className={PRIMARY_BUTTON}
        disabled={busy !== null}
        onClick={() => run('activate')}
      >
        {busy === 'activate' ? translate('busy') : translate('activate')}
      </button>
      <button
        type="button"
        className={SECONDARY_BUTTON}
        disabled={busy !== null}
        onClick={() => run('refresh')}
      >
        {busy === 'refresh' ? translate('busy') : translate('refresh')}
      </button>
      <button
        type="button"
        className={DANGER_BUTTON}
        disabled={busy !== null}
        onClick={onDisconnect}
      >
        {confirming ? translate('confirmDisconnect') : translate('disconnect')}
      </button>
    </div>
  );
}

const ORGANISER_DISCONNECTED_VIEW: MollieConnectView = {
  connected: false,
  organizationName: null,
  onboardingStatus: null,
  canReceivePayments: false,
  methods: {},
  disconnectedReason: 'organiser',
};

function useMollieActions(props: MollieConnectSectionProps) {
  const translate = useTranslations('organization.payments.mollie');
  const genericError = translate('genericError');
  const [busy, setBusy] = useState<MollieAction | null>(null);
  const [freshView, setFreshView] = useState<MollieConnectView | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function perform(action: MollieAction, accessToken: string): Promise<void> {
    const access = { accessToken, organizationId: props.organization.id, genericError };
    if (action === 'authorize') {
      const { url } = await callMollieConnect<{ url: string }>('authorize-url', 'GET', access);
      window.location.href = url;
      return;
    }
    if (action === 'disconnect') {
      await callMollieConnect('disconnect', 'POST', access);
      setFreshView(ORGANISER_DISCONNECTED_VIEW);
    } else if (action === 'activate') {
      await callMollieConnect('activate-methods', 'POST', access);
      setFreshView(await callMollieConnect<MollieConnectView>('status', 'GET', access));
    } else {
      setFreshView(await callMollieConnect<MollieConnectView>('status', 'GET', access));
    }
    props.onChanged();
  }

  async function run(action: MollieAction): Promise<void> {
    setActionError(null);
    setBusy(action);
    try {
      const accessToken = await props.accessTokenProvider();
      if (!accessToken) {
        setActionError(translate('notSignedIn'));
        return;
      }
      await perform(action, accessToken);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : genericError);
    } finally {
      setBusy(null);
    }
  }

  return { busy, freshView, actionError, run };
}

export default function MollieConnectSection(props: MollieConnectSectionProps) {
  const { busy, freshView, actionError, run } = useMollieActions(props);
  const view = freshView ?? mollieViewFromOrganization(props.organization);
  return (
    <div className="space-y-4">
      {props.connectError && !view.connected && (
        <MollieConnectFailure
          message={props.connectError}
          busy={busy !== null}
          onRetry={() => void run('authorize')}
        />
      )}
      <MollieStatusBanner view={view} />
      {view.connected ? (
        <>
          <MollieAccountDetails view={view} />
          <MollieMethodBadges methods={view.methods} />
          <MollieConnectedActions busy={busy} run={(action) => void run(action)} />
        </>
      ) : (
        <MollieConnectButtons busy={busy} run={(action) => void run(action)} />
      )}
      {actionError && <MollieActionError message={actionError} />}
    </div>
  );
}
