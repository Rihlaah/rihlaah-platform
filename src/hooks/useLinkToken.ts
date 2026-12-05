'use client';

import { useEffect, useRef, useState } from 'react';

// Card #587: the pages behind a mailed link. The raw token is read once and
// taken out of the address bar at once (history, referrers and screenshots
// must never hold it). Reading it never uses it up.

export type LinkTokenReading =
  { kind: 'reading' } | { kind: 'token'; token: string } | { kind: 'missing' } | { kind: 'legacy' };

const READING: LinkTokenReading = { kind: 'reading' };

/** An old GoTrue link: tokens in the fragment, or a `?code=` without our own `?token=`. */
function isLegacyGoTrueLink(url: URL): boolean {
  const fragment = url.hash.replace(/^#/, '');
  const fragmentParams = new URLSearchParams(fragment);
  return (
    fragmentParams.has('access_token') ||
    fragmentParams.get('type') === 'recovery' ||
    (url.searchParams.has('code') && !url.searchParams.has('token'))
  );
}

function readLinkToken(url: URL): LinkTokenReading {
  const token = url.searchParams.get('token');
  if (token) {
    return { kind: 'token', token };
  }
  return isLegacyGoTrueLink(url) ? { kind: 'legacy' } : { kind: 'missing' };
}

/** Reads the link once, then removes the query string and fragment from the address bar. */
export function useLinkToken(): LinkTokenReading {
  const [reading, setReading] = useState<LinkTokenReading>(READING);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) {
      return;
    }
    done.current = true;
    const url = new URL(window.location.href);
    window.history.replaceState(null, '', url.pathname);
    setReading(readLinkToken(url));
  }, []);

  return reading;
}
