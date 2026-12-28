import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #756: the 404 of a gated public page must not show who the organization is. For an
// organization whose website runs on the site API the not-found page is the neutral Rihlaah page,
// the one an unknown organization gets (an unknown trip of an ordinary organization stays branded).

const mocks = vi.hoisted(() => ({ arePublicPagesOff: vi.fn() }));

const tableRows: Record<string, unknown> = {
  organizations: { id: 'org-1', company_name: 'Demo Travel', email: null, phone: null },
  organization_booking_settings: { branding_button_color: '#123456' },
};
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
vi.mock('@/lib/services/sites/public-pages-rule', () => ({
  arePublicPagesOff: mocks.arePublicPagesOff,
}));

const { resolveBookingNotFoundBranding } =
  await import('@/lib/services/booking/booking-not-found-context');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.arePublicPagesOff.mockResolvedValue(false);
});

describe('resolveBookingNotFoundBranding with public pages on', () => {
  it('keeps the organization branding', async () => {
    const result = await resolveBookingNotFoundBranding('demo-travel');

    expect(result.organization.company_name).toBe('Demo Travel');
    expect(result.isActiveOrganization).toBe(true);
  });
});

describe('resolveBookingNotFoundBranding with public pages off', () => {
  it('is the neutral Rihlaah page, like an unknown organization', async () => {
    mocks.arePublicPagesOff.mockResolvedValue(true);

    const result = await resolveBookingNotFoundBranding('demo-travel');

    expect(result.organization.company_name).toBe('Rihlaah');
    expect(result.isActiveOrganization).toBe(false);
    expect(result.checkoutTemplate).toBeNull();
    expect(mocks.arePublicPagesOff).toHaveBeenCalledWith('org-1');
  });
});
