import type { PlatformAccessDenialReason } from '@/lib/auth/platform-access';

/** Login copy per platform access denial reason (none exist today). */
const DENIAL_MESSAGES: Record<PlatformAccessDenialReason, string> = {};

function isDenialReason(value: string): value is PlatformAccessDenialReason {
  return Object.hasOwn(DENIAL_MESSAGES, value);
}

/** Reads a denial reason the middleware put on /login?error=…, if any. */
export function parsePlatformAccessDenial(search: string): PlatformAccessDenialReason | null {
  const error = new URLSearchParams(search).get('error');
  return error && isDenialReason(error) ? error : null;
}

export function PlatformAccessNotice({ reason }: { reason: PlatformAccessDenialReason }) {
  return (
    <div
      role="alert"
      className="text-lg-custom rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600"
    >
      <p>{DENIAL_MESSAGES[reason]}</p>
    </div>
  );
}
