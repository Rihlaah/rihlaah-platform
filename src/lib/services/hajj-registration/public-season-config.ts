import type { PublicHajjApiSeason } from './public-season-gate';

// Card #683: GET /api/public/hajj/[org]/[season]. Everything the registration form needs to know
// about the season, and nothing that identifies a database row.

function emptyToNull(value: string | null | undefined): string | null {
  return value?.trim() ? value.trim() : null;
}

export function toPublicSeasonConfig({
  organization,
  season,
  registrationState,
}: PublicHajjApiSeason) {
  return {
    organization: {
      name: organization.company_name ?? organization.slug,
      email: emptyToNull(organization.email),
      phone: emptyToNull(organization.phone),
    },
    season: {
      label: season.label,
      slug: season.slug,
      hijri_year: season.hijri_year,
      expected_start_date: season.expected_start_date,
      expected_end_date: season.expected_end_date,
      registration_opens_at: season.registration_opens_at,
      registration_closes_at: season.registration_closes_at,
      registration_state: registrationState,
      min_age: season.min_age,
      max_persons: season.max_persons,
      privacy_url: emptyToNull(season.privacy_url),
      whatsapp_number: emptyToNull(season.contact?.whatsapp_number),
      community_url: emptyToNull(season.contact?.community_url),
      saudi_partner_names: (season.saudi_partner_names ?? []).filter((name) => name.trim()),
      passport_copy_requirement: season.passport_copy_requirement,
      photo_requirement: season.photo_requirement,
    },
  };
}
