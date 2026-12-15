'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { buildActivationAppLink, isMobileUserAgent } from '@/lib/activation/activation-app-link';
import { readTokenFromSearch } from '@/lib/activation/activation-page-state';

import ActivationPasswordForm from './ActivationPasswordForm';
import { LoadingView, PageShell, PRIMARY_BUTTON_CLASS } from './ActivationViews';

import type { PasswordProblem } from '@/lib/auth-policy/password-policy';

// Valid-token screen (card #656). On a phone it is a bridge page like
// /reset-app: the user taps through into the app (never an automatic
// redirect: iOS refuses a custom scheme without a user gesture) and can fall
// back to the password form in the browser. Desktop shows the form directly.

interface ActivationValidViewProps {
  displayName: string | null;
  appOnly: boolean | null;
  error: string | null;
  busy: boolean;
  serverProblems?: PasswordProblem[] | null;
  onSubmit: (password: string) => void;
}

type AppLinkDetection =
  { kind: 'pending' } | { kind: 'desktop' } | { kind: 'mobile'; appUrl: string };

// App-only users (pilgrim/guide) always get the bridge; organizers never do.
// An older backend does not say, so then a phone user agent decides.
// Detected after mount so server and first client render match.
function useAppLinkDetection(appOnly: boolean | null): AppLinkDetection {
  const [detection, setDetection] = useState<AppLinkDetection>({ kind: 'pending' });

  useEffect(() => {
    const token = readTokenFromSearch(window.location.search);
    const wantsBridge = appOnly ?? isMobileUserAgent(window.navigator.userAgent);
    if (token && wantsBridge) {
      setDetection({ kind: 'mobile', appUrl: buildActivationAppLink(window.location.host, token) });
    } else {
      setDetection({ kind: 'desktop' });
    }
  }, [appOnly]);

  return detection;
}

interface OpenAppViewProps {
  appUrl: string;
  displayName: string | null;
  onUseBrowser: () => void;
}

function OpenAppView({ appUrl, displayName, onUseBrowser }: OpenAppViewProps) {
  const translate = useTranslations('auth.activation');
  return (
    <PageShell>
      <div className="mb-8 text-center">
        <h2 className="mb-2 text-2xl font-bold text-gray-800">
          {displayName
            ? translate.rich('welcome', { name: displayName, bdi: (chunks) => <bdi>{chunks}</bdi> })
            : translate('activateTitle')}
        </h2>
        <p className="text-sm text-gray-600">{translate('openAppIntro')}</p>
      </div>
      <a href={appUrl} className={PRIMARY_BUTTON_CLASS}>
        {translate('openApp')}
      </a>
      <p className="mt-8 text-center text-sm text-gray-600">
        {translate('buttonNotWorking')}{' '}
        <button
          type="button"
          onClick={onUseBrowser}
          className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
        >
          {translate('useBrowser')}
        </button>
      </p>
    </PageShell>
  );
}

export default function ActivationValidView(props: ActivationValidViewProps) {
  const detection = useAppLinkDetection(props.appOnly);
  const [useBrowser, setUseBrowser] = useState(false);

  if (detection.kind === 'pending') {
    return <LoadingView />;
  }
  if (detection.kind === 'mobile' && !useBrowser) {
    return (
      <OpenAppView
        appUrl={detection.appUrl}
        displayName={props.displayName}
        onUseBrowser={() => setUseBrowser(true)}
      />
    );
  }
  const { appOnly: _appOnly, ...formProps } = props;
  return <ActivationPasswordForm {...formProps} />;
}
