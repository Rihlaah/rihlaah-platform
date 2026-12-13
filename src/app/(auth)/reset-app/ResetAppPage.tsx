'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { buildAppResetUrl, parseRecoveryErrorCode, resolveAppScheme } from '@/lib/auth/reset-app';
import { parseHashRecoveryTokens } from '@/lib/auth/reset-password';
import Logo from '@/components/layout/Logo';

// Bridge page for password resets requested from the mobile app. The email
// link cannot 302 straight into the app's custom URL scheme (iOS Safari and
// in-app email browsers reject that with "address is invalid"), so GoTrue
// lands here instead and the user taps through — a user-gesture hand-off that
// every browser allows. The recovery-token fragment never leaves the browser:
// it is forwarded untouched to <scheme>://reset-callback/ (or to
// /reset-password for the in-browser fallback).

type BridgeState =
  { kind: 'loading' } | { kind: 'invalid' } | { kind: 'ready'; appUrl: string; browserUrl: string };

function readBridgeState(location: { search: string; hash: string }): BridgeState {
  if (parseRecoveryErrorCode(location.hash) !== null) {
    return { kind: 'invalid' };
  }
  if (!parseHashRecoveryTokens(location.hash)) {
    return { kind: 'invalid' };
  }
  const scheme = resolveAppScheme(new URLSearchParams(location.search).get('scheme'));
  return {
    kind: 'ready',
    appUrl: buildAppResetUrl(scheme, location.hash),
    browserUrl: `/reset-password${location.hash}`,
  };
}

function useBridgeState(): BridgeState {
  const [state, setState] = useState<BridgeState>({ kind: 'loading' });

  useEffect(() => {
    setState(readBridgeState(window.location));
  }, []);

  return state;
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        {children}
      </div>
    </div>
  );
}

function LoadingView() {
  const translate = useTranslations('common.status');
  return (
    <PageShell>
      <p className="text-center text-gray-500">{translate('loading')}</p>
    </PageShell>
  );
}

function InvalidLinkView() {
  const translate = useTranslations('auth.resetApp');
  return (
    <PageShell>
      <div className="rounded-md border border-red-200 bg-red-50 px-6 py-4 text-center text-red-600">
        <h2 className="mb-2 font-semibold">{translate('invalidTitle')}</h2>
        <p className="text-sm">{translate('invalidBody')}</p>
      </div>
    </PageShell>
  );
}

function OpenAppView({ appUrl, browserUrl }: { appUrl: string; browserUrl: string }) {
  const translate = useTranslations('auth.resetApp');
  return (
    <PageShell>
      <div className="mb-8 text-center">
        <h2 className="mb-2 text-2xl font-bold text-gray-800">{translate('title')}</h2>
        <p className="text-sm text-gray-600">{translate('intro')}</p>
      </div>
      <a
        href={appUrl}
        className="block w-full rounded-md bg-yellow-400 px-4 py-3 text-center font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none"
      >
        {translate('openApp')}
      </a>
      <p className="mt-8 text-center text-sm text-gray-600">
        {translate('buttonNotWorking')}{' '}
        <a
          href={browserUrl}
          className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
        >
          {translate('useBrowser')}
        </a>
      </p>
    </PageShell>
  );
}

export default function ResetAppPage() {
  const state = useBridgeState();

  if (state.kind === 'loading') {
    return <LoadingView />;
  }
  if (state.kind === 'invalid') {
    return <InvalidLinkView />;
  }
  return <OpenAppView appUrl={state.appUrl} browserUrl={state.browserUrl} />;
}
