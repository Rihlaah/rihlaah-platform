import { describe, expect, it, vi } from 'vitest';

const tableRows: Record<string, unknown> = {};
vi.mock('@/lib/supabase/admin', () => {
  const query = (table: string): Record<string, unknown> => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({ data: tableRows[table] ?? null }),
    };
    return chain;
  };
  return { getSupabaseAdmin: () => ({ from: query }) };
});

const { resolveBookingNotFoundBranding } =
  await import('@/lib/services/booking/booking-not-found-context');
const { bookingOrgSlugFromPath } = await import('@/lib/services/booking/booking-org-slug-header');

describe('bookingOrgSlugFromPath', () => {
  it('reads the organization slug from a booking trip path', () => {
    expect(bookingOrgSlugFromPath('/book/umrah-travel/some-trip')).toBe('umrah-travel');
  });

  it('is null for paths that are not a booking trip path', () => {
    expect(bookingOrgSlugFromPath('/book')).toBeNull();
    expect(bookingOrgSlugFromPath('/dashboard/x/y')).toBeNull();
  });
});

describe('resolveBookingNotFoundBranding', () => {
  it('is the neutral Rihlaah page without an organization slug', async () => {
    const result = await resolveBookingNotFoundBranding(null);

    expect(result.organization.company_name).toBe('Rihlaah');
  });

  it('is the neutral Rihlaah page when no active organization has the slug', async () => {
    delete tableRows.organizations;

    const result = await resolveBookingNotFoundBranding('unknown-org');

    expect(result.organization.company_name).toBe('Rihlaah');
  });

  it('uses the organization name and its own colours for an active organization', async () => {
    tableRows.organizations = { id: 'org-1', company_name: 'Umrah Travel' };
    tableRows.organization_booking_settings = {
      branding_button_color: '#123456',
      branding_logo_url: null,
    };

    const result = await resolveBookingNotFoundBranding('umrah-travel');

    expect(result.organization.company_name).toBe('Umrah Travel');
    expect(result.branding.branding_button_color).toBe('#123456');
    expect(result.branding.branding_logo_url).toContain('/logos/');
  });

  it('carries no checkout template on the neutral page for an unknown organization', async () => {
    delete tableRows.organizations;

    const result = await resolveBookingNotFoundBranding('unknown-org');

    expect(result.isActiveOrganization).toBe(false);
    expect(result.checkoutTemplate).toBeNull();
  });

  it("carries an active organization's checkout template and template org info", async () => {
    tableRows.organizations = {
      id: 'org-1',
      company_name: 'Celebrity Hajj',
      phone: '0206167899',
      email: 'info@example.com',
    };
    tableRows.organization_booking_settings = {
      branding_logo_url: 'https://cdn.example.com/logo.png',
      checkout_template: 'celebrity-holidays-hajj',
    };

    const result = await resolveBookingNotFoundBranding('celebrity-hajj');

    expect(result.isActiveOrganization).toBe(true);
    expect(result.checkoutTemplate).toBe('celebrity-holidays-hajj');
    expect(result.templateOrg).toEqual({
      companyName: 'Celebrity Hajj',
      phone: '0206167899',
      email: 'info@example.com',
      website: null,
      logoUrl: 'https://cdn.example.com/logo.png',
      address: null,
      postalCode: null,
      city: null,
      cocNumber: null,
      vatNumber: null,
    });
    expect(result.branding).not.toHaveProperty('checkout_template');
  });

  it('is null for an active organization without booking settings', async () => {
    tableRows.organizations = { id: 'org-1', company_name: 'Umrah Travel' };
    delete tableRows.organization_booking_settings;

    const result = await resolveBookingNotFoundBranding('umrah-travel');

    expect(result.isActiveOrganization).toBe(true);
    expect(result.checkoutTemplate).toBeNull();
  });
});
