import { ADMIN_USE_ADMIN_APP, type PlatformAccessDenialReason } from '@/lib/auth/platform-access';

const ADMIN_APP_MESSAGE =
  'Dit account heeft beheerdersrechten en kan niet inloggen op het Rihlaah-platform. ' +
  'Log in via de Rihlaah beheeromgeving.';

/** Reads a denial reason the middleware put on /login?error=…, if any. */
export function parsePlatformAccessDenial(search: string): PlatformAccessDenialReason | null {
  const error = new URLSearchParams(search).get('error');
  return error === ADMIN_USE_ADMIN_APP ? ADMIN_USE_ADMIN_APP : null;
}

function AdminAppLink() {
  // Public build-time URL of rihlaah-admin per environment. Without it the
  // message still explains the block; only the shortcut link is hidden.
  const adminAppUrl = process.env.NEXT_PUBLIC_ADMIN_URL;
  if (!adminAppUrl) {
    return null;
  }
  return (
    <a href={adminAppUrl} className="mt-2 block font-semibold underline hover:text-red-800">
      Naar de beheeromgeving
    </a>
  );
}

export function PlatformAccessNotice({ reason }: { reason: PlatformAccessDenialReason }) {
  if (reason !== ADMIN_USE_ADMIN_APP) {
    return null;
  }
  return (
    <div
      role="alert"
      className="text-lg-custom rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600"
    >
      <p>{ADMIN_APP_MESSAGE}</p>
      <AdminAppLink />
    </div>
  );
}
