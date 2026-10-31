'use client';

import { useState } from 'react';

import {
  deriveMollieConnectState,
  methodBadgeTone,
  MOLLIE_METHOD_LABELS,
  mollieViewFromOrganization,
} from '@/lib/utils/mollie-connect-state';

import type { Organization } from '@/lib/types';
import type {
  MethodBadgeTone,
  MollieConnectState,
  MollieConnectView,
} from '@/lib/utils/mollie-connect-state';

// The "Mollie" block on Mijn organisatie (plan v3 §4 Card 11, setup guide
// Part 8): connect an existing account or create one, follow onboarding,
// activate the pilot methods, and disconnect.

const API_BASE = '/api/organizer/mollie-connect';
const MOLLIE_DASHBOARD_URL = 'https://my.mollie.com/dashboard';
const GENERIC_ERROR = 'Er is een fout opgetreden bij Mollie';
const PRIMARY_BUTTON =
  'rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50';
const DANGER_BUTTON =
  'rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50';

type MollieAction = 'authorize' | 'client-link' | 'activate' | 'refresh' | 'disconnect';

export interface MollieConnectSectionProps {
  organization: Organization;
  accessTokenProvider: () => Promise<string | null>;
  onChanged: () => void;
  /** Dutch sentence for a failed connect attempt (from the OAuth callback redirect). */
  connectError?: string | null;
}

async function callMollieConnect<T>(
  path: string,
  method: 'GET' | 'POST',
  accessToken: string,
): Promise<T> {
  const response = await fetch(`${API_BASE}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(body.error ?? GENERIC_ERROR);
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

function statusText(state: MollieConnectState): string {
  switch (state) {
    case 'disconnected':
      return 'Koppeling verbroken, opnieuw koppelen';
    case 'needs-data':
      return 'Mollie heeft nog gegevens nodig';
    case 'in-review':
      return 'Mollie controleert je gegevens';
    case 'connected':
      return 'Mollie is gekoppeld en actief ✔';
    default:
      return 'Niet gekoppeld';
  }
}

function MollieStatusBanner({ view }: { view: MollieConnectView }) {
  const state = deriveMollieConnectState(view);
  return (
    <div className={`rounded-lg p-4 ${STATUS_STYLES[state]}`} data-testid="mollie-status">
      <p className="font-medium">{statusText(state)}</p>
      {state === 'needs-data' && (
        <a
          href={view.dashboardUrl ?? MOLLIE_DASHBOARD_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-sm underline"
        >
          Ga naar het Mollie-dashboard
        </a>
      )}
    </div>
  );
}

function MollieConnectFailure(props: { message: string; busy: boolean; onRetry: () => void }) {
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
        Opnieuw koppelen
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
  return (
    <div className="text-sm text-gray-700" data-testid="mollie-account">
      <p>Gekoppeld met: {view.organizationName ?? 'Mollie-account'}</p>
      {view.profileId && <p className="text-gray-500">Profiel-ID: {view.profileId}</p>}
    </div>
  );
}

const BADGE_STYLES: Record<MethodBadgeTone, string> = {
  active: 'bg-green-100 text-green-800',
  pending: 'bg-yellow-100 text-yellow-800',
  rejected: 'bg-red-100 text-red-800',
  inactive: 'bg-gray-100 text-gray-600',
};

const BADGE_TEXT: Record<MethodBadgeTone, string> = {
  active: 'Actief',
  pending: 'In behandeling',
  rejected: 'Afgewezen',
  inactive: 'Niet actief',
};

function MollieMethodBadges({ methods }: { methods: Record<string, string> }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Betaalmethodes bij Mollie">
      {MOLLIE_METHOD_LABELS.map(({ id, label }) => {
        const tone = methodBadgeTone(methods[id]);
        return (
          <li key={id} className={`rounded-full px-3 py-1 text-sm ${BADGE_STYLES[tone]}`}>
            {label}: {BADGE_TEXT[tone]}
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
  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        className={PRIMARY_BUTTON}
        disabled={busy !== null}
        onClick={() => run('authorize')}
      >
        {busy === 'authorize' ? 'Verbinden...' : 'Koppel bestaand Mollie-account'}
      </button>
      <button
        type="button"
        className={SECONDARY_BUTTON}
        disabled={busy !== null}
        onClick={() => run('client-link')}
      >
        {busy === 'client-link' ? 'Bezig...' : 'Maak Mollie-account aan'}
      </button>
    </div>
  );
}

function MollieConnectedActions({ busy, run }: ActionButtonsProps) {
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
        {busy === 'activate' ? 'Bezig...' : 'Activeer betaalmethodes'}
      </button>
      <button
        type="button"
        className={SECONDARY_BUTTON}
        disabled={busy !== null}
        onClick={() => run('refresh')}
      >
        {busy === 'refresh' ? 'Bezig...' : 'Ververs status'}
      </button>
      <button
        type="button"
        className={DANGER_BUTTON}
        disabled={busy !== null}
        onClick={onDisconnect}
      >
        {confirming ? 'Weet je het zeker? Ontkoppelen bevestigen' : 'Ontkoppelen'}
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
  const [busy, setBusy] = useState<MollieAction | null>(null);
  const [freshView, setFreshView] = useState<MollieConnectView | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function perform(action: MollieAction, accessToken: string): Promise<void> {
    if (action === 'authorize' || action === 'client-link') {
      const path = action === 'authorize' ? 'authorize-url' : 'client-link';
      const method = action === 'authorize' ? 'GET' : 'POST';
      const { url } = await callMollieConnect<{ url: string }>(path, method, accessToken);
      window.location.href = url;
      return;
    }
    if (action === 'disconnect') {
      await callMollieConnect('disconnect', 'POST', accessToken);
      setFreshView(ORGANISER_DISCONNECTED_VIEW);
    } else if (action === 'activate') {
      await callMollieConnect('activate-methods', 'POST', accessToken);
      setFreshView(await callMollieConnect<MollieConnectView>('status', 'GET', accessToken));
    } else {
      setFreshView(await callMollieConnect<MollieConnectView>('status', 'GET', accessToken));
    }
    props.onChanged();
  }

  async function run(action: MollieAction): Promise<void> {
    setActionError(null);
    setBusy(action);
    try {
      const accessToken = await props.accessTokenProvider();
      if (!accessToken) {
        setActionError('Niet ingelogd');
        return;
      }
      await perform(action, accessToken);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : GENERIC_ERROR);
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
