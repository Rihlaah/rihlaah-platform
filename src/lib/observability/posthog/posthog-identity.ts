import posthog from 'posthog-js';

import { isPosthogActive, isPosthogIdentifiable } from '@/lib/observability/posthog/posthog-client';

// Card #667: a signed-in user is known to PostHog by the auth user UUID and
// four properties. Never a name, an e-mail address or passport data.

export const POSTHOG_PLATFORM = 'web';

export interface PosthogIdentitySource {
  auth_user_id: string;
  role: readonly string[] | string | null | undefined;
  organization_id?: string | null;
}

export interface PosthogIdentityProperties {
  role: string[];
  organization_id: string | null;
  app_version: string | null;
  platform: typeof POSTHOG_PLATFORM;
}

function rolesOf(role: PosthogIdentitySource['role']): string[] {
  if (Array.isArray(role)) {
    return [...role];
  }
  return typeof role === 'string' && role ? [role] : [];
}

/** Picks the allowed fields only, whatever else the users row carries. */
export function posthogIdentityProperties(user: PosthogIdentitySource): PosthogIdentityProperties {
  return {
    role: rolesOf(user.role),
    organization_id: user.organization_id ?? null,
    app_version: process.env.NEXT_PUBLIC_APP_VERSION ?? null,
    platform: POSTHOG_PLATFORM,
  };
}

/** Identifies the user and starts the replay, which waits for a sign-in. */
export function identifyPosthogUser(user: PosthogIdentitySource): void {
  if (!isPosthogIdentifiable()) {
    return;
  }
  posthog.identify(user.auth_user_id, posthogIdentityProperties(user));
  posthog.startSessionRecording();
}

/** Every sign-out: stop the replay and continue under a new anonymous id. */
export function resetPosthogUser(): void {
  if (!isPosthogIdentifiable()) {
    return;
  }
  posthog.stopSessionRecording();
  posthog.reset();
}

/** True when this browser still carries an identified PostHog user. */
export function isPosthogUserIdentified(): boolean {
  return isPosthogActive() && posthog._isIdentified();
}
