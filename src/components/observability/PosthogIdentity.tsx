'use client';

import { useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';

import { isPosthogIdentifiable } from '@/lib/observability/posthog/posthog-client';
import { usePosthogIdentify, usePosthogSignOutReset } from '@/hooks/usePosthogIdentity';

// Card #667: links the PostHog session to the signed-in user. Renders nothing
// and does nothing unless instrumentation-client.ts started PostHog on the app host:
// public pages record anonymous visitors and never identify them.

const SIGNED_IN_AREA = '/dashboard';

function isSignedInArea(pathname: string): boolean {
  return pathname === SIGNED_IN_AREA || pathname.startsWith(`${SIGNED_IN_AREA}/`);
}

// PostHog starts once, before hydration, so there is nothing to subscribe to.
function subscribeToNothing(): () => void {
  return () => undefined;
}

function SignedInIdentity() {
  usePosthogIdentify();
  return null;
}

function ActivePosthogIdentity() {
  const pathname = usePathname() ?? '';
  usePosthogSignOutReset(pathname);
  return isSignedInArea(pathname) ? <SignedInIdentity /> : null;
}

export default function PosthogIdentity() {
  const active = useSyncExternalStore(subscribeToNothing, isPosthogIdentifiable, () => false);
  return active ? <ActivePosthogIdentity /> : null;
}
