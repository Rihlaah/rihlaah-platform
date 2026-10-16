// Picks the Mollie website profile payments are created on (plan v3 §4
// Card 11). One profile is the common case; with several, prefer the one
// whose website looks like the organization's, then the first live-mode
// profile, then the first. Those last two are flagged as ambiguous so the
// caller can raise an alert for a human to double-check.

const MIN_SLUG_LENGTH = 3;

export interface MollieProfile {
  id: string;
  name?: string;
  mode?: string;
  status?: string;
  website?: string | null;
}

export interface ProfileChoice {
  profile: MollieProfile | null;
  ambiguous: boolean;
}

function alphanumeric(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function websiteHost(website: string | null | undefined): string | null {
  if (!website) {
    return null;
  }
  try {
    return new URL(website.includes('://') ? website : `https://${website}`).hostname;
  } catch {
    return null;
  }
}

function websiteMatchesSlug(profile: MollieProfile, organizationSlug: string): boolean {
  const host = websiteHost(profile.website);
  const slug = alphanumeric(organizationSlug);
  return host !== null && slug.length >= MIN_SLUG_LENGTH && alphanumeric(host).includes(slug);
}

function matchBySlug(
  profiles: MollieProfile[],
  organizationSlug: string | null | undefined,
): MollieProfile | undefined {
  return organizationSlug
    ? profiles.find((profile) => websiteMatchesSlug(profile, organizationSlug))
    : undefined;
}

export function selectMollieProfile(
  profiles: MollieProfile[],
  organizationSlug: string | null | undefined,
): ProfileChoice {
  if (profiles.length <= 1) {
    return { profile: profiles[0] ?? null, ambiguous: false };
  }
  const matched = matchBySlug(profiles, organizationSlug);
  if (matched) {
    return { profile: matched, ambiguous: false };
  }
  const live = profiles.find((profile) => profile.mode === 'live');
  return { profile: live ?? profiles[0], ambiguous: true };
}
