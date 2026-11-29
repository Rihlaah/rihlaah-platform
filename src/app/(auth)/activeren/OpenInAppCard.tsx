'use client';

import { useEffect, useState } from 'react';

import { buildActivationAppLink, isMobileUserAgent } from '@/lib/activation/activation-app-link';
import { readTokenFromSearch } from '@/lib/activation/activation-page-state';

import { PRIMARY_BUTTON_CLASS } from './ActivationViews';

// Mobile only (card #656). Detected after mount so server and first client
// render match. A tapped <a href> is required: iOS refuses a redirect into a
// custom scheme without a user gesture.
function useAppActivationLink(): string | null {
  const [appLink, setAppLink] = useState<string | null>(null);

  useEffect(() => {
    const token = readTokenFromSearch(window.location.search);
    if (token && isMobileUserAgent(window.navigator.userAgent)) {
      setAppLink(buildActivationAppLink(window.location.host, token));
    }
  }, []);

  return appLink;
}

export default function OpenInAppCard() {
  const appLink = useAppActivationLink();
  if (!appLink) {
    return null;
  }
  return (
    <div className="mb-8" data-testid="open-in-app">
      <p className="mb-3 text-sm text-gray-700">
        Pelgrim of begeleider? Activeer je account in de Rihlaah app.
      </p>
      <a href={appLink} className={PRIMARY_BUTTON_CLASS}>
        Open in de Rihlaah app
      </a>
      <p className="mt-3 text-sm text-gray-600">
        Of stel hieronder je wachtwoord in via de website. Dat is voor wie de app niet heeft en voor
        organisatoren.
      </p>
    </div>
  );
}
