// Where "Ga naar het Mollie-dashboard" sends the organiser. With both Mollie
// ids known it opens the website profile settings directly; otherwise it uses
// the onboarding link Mollie gave us, or the general dashboard.

export const MOLLIE_DASHBOARD_URL = 'https://my.mollie.com/dashboard';

export interface MollieDashboardUrlInput {
  organizationId?: string | null;
  profileId?: string | null;
  fallbackUrl?: string | null;
}

export function mollieDashboardUrl(input: MollieDashboardUrlInput): string {
  const { organizationId, profileId, fallbackUrl } = input;
  if (organizationId && profileId) {
    const organization = encodeURIComponent(organizationId);
    const profile = encodeURIComponent(profileId);
    return `${MOLLIE_DASHBOARD_URL}/${organization}/settings/profiles/${profile}`;
  }
  return fallbackUrl ?? MOLLIE_DASHBOARD_URL;
}
