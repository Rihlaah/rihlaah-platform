import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #703: the organisation behind a public page, with its default language
// (organizations.default_locale). Service role: the visitor is not signed in.

export interface OrganizationLocale {
  organizationId: string;
  defaultLocale: string | null;
}

interface OrganizationLocaleRow {
  id: string;
  default_locale: string | null;
}

interface BookingOrganizationRow {
  organization_id: string;
  organization: { default_locale: string | null } | null;
}

const ORGANIZATION_COLUMNS = 'id, default_locale';

function toOrganizationLocale(row: OrganizationLocaleRow | null): OrganizationLocale | null {
  return row ? { organizationId: row.id, defaultLocale: row.default_locale } : null;
}

async function findBySlug(slug: string): Promise<OrganizationLocaleRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(ORGANIZATION_COLUMNS)
    .eq('slug', slug)
    .maybeSingle<OrganizationLocaleRow>();
  return error ? null : data;
}

// The booking page also accepts the company name in place of the slug.
async function findByCompanyName(name: string): Promise<OrganizationLocaleRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(ORGANIZATION_COLUMNS)
    .ilike('company_name', name)
    .eq('status', 'active')
    .maybeSingle<OrganizationLocaleRow>();
  return error ? null : data;
}

export async function findOrganizationLocaleBySlug(
  slug: string,
): Promise<OrganizationLocale | null> {
  return toOrganizationLocale((await findBySlug(slug)) ?? (await findByCompanyName(slug)));
}

export async function findOrganizationLocaleByBooking(
  bookingId: string,
): Promise<OrganizationLocale | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('organization_id, organization:organizations(default_locale)')
    .eq('id', bookingId)
    .maybeSingle<BookingOrganizationRow>();
  if (error || !data) {
    return null;
  }
  return {
    organizationId: data.organization_id,
    defaultLocale: data.organization?.default_locale ?? null,
  };
}

// The pay page names a payment; its booking names the organisation.
export async function findOrganizationLocaleByPayment(
  paymentId: string,
): Promise<OrganizationLocale | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('booking:bookings(organization_id, organization:organizations(default_locale))')
    .eq('id', paymentId)
    .maybeSingle<{ booking: BookingOrganizationRow | null }>();
  if (error || !data?.booking) {
    return null;
  }
  return {
    organizationId: data.booking.organization_id,
    defaultLocale: data.booking.organization?.default_locale ?? null,
  };
}

// The mailed profile-completion link names a booking through its token.
export async function findOrganizationLocaleByCompletionToken(
  token: string,
): Promise<OrganizationLocale | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_completion_tokens')
    .select('booking:bookings!inner(organization_id, organization:organizations(default_locale))')
    .eq('token', token)
    .maybeSingle<{ booking: BookingOrganizationRow | null }>();
  if (error || !data?.booking) {
    return null;
  }
  return {
    organizationId: data.booking.organization_id,
    defaultLocale: data.booking.organization?.default_locale ?? null,
  };
}

// The mailed passport-update link names a pilgrim through its token.
export async function findOrganizationLocaleByPassportUpdateToken(
  token: string,
): Promise<OrganizationLocale | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('passport_update_tokens')
    .select('pilgrim:pilgrims!inner(organization_id)')
    .eq('token', token)
    .maybeSingle<{ pilgrim: { organization_id: string } | null }>();
  const organizationId = error ? null : data?.pilgrim?.organization_id;
  if (!organizationId) {
    return null;
  }
  return { organizationId, defaultLocale: await findOrganizationDefaultLocale(organizationId) };
}

/** The organisation's default language code, null when it cannot be read. */
export async function findOrganizationDefaultLocale(
  organizationId: string,
): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('default_locale')
    .eq('id', organizationId)
    .maybeSingle<{ default_locale: string | null }>();
  return error ? null : (data?.default_locale ?? null);
}
