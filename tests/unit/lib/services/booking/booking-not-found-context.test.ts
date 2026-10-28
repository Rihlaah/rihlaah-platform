import { describe, expect, it, vi } from 'vitest';

vi.mock('react', () => ({
  cache: <T>(factory: () => T) => {
    let memo: T | undefined;
    return () => (memo ??= factory());
  },
}));

const tableRows: Record<string, unknown> = {};
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: tableRows[table] }) }) }),
    }),
  }),
}));

const { rememberOrganizationForNotFound, resolveBookingNotFoundBranding } =
  await import('@/lib/services/booking/booking-not-found-context');

describe('resolveBookingNotFoundBranding', () => {
  it('is the neutral Rihlaah page when no active organization was resolved', async () => {
    const result = await resolveBookingNotFoundBranding();

    expect(result.organization.company_name).toBe('Rihlaah');
  });

  it('uses the organization name and its own colours once the org is remembered', async () => {
    tableRows.organizations = { company_name: 'Umrah Travel' };
    tableRows.organization_booking_settings = {
      branding_button_color: '#123456',
      branding_logo_url: null,
    };
    rememberOrganizationForNotFound('org-1');

    const result = await resolveBookingNotFoundBranding();

    expect(result.organization.company_name).toBe('Umrah Travel');
    expect(result.branding.branding_button_color).toBe('#123456');
    expect(result.branding.branding_logo_url).toContain('/logos/');
  });
});
