// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as BookingsModule from '@/hooks/queries/useBookings';
import type * as OrganizationStorageModule from '@/lib/storage/organization-storage';

// #650: the refund edge function only allows the base CORS headers, so the browser
// must not send X-Organization-Id (the organization travels in the body).

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

vi.mock('@/lib/storage/organization-storage', async (importOriginal) => ({
  ...(await importOriginal<typeof OrganizationStorageModule>()),
  getCurrentOrganizationId: () => 'org-1',
}));

vi.mock('@/hooks/queries/useBookings', async (importOriginal) => ({
  ...(await importOriginal<typeof BookingsModule>()),
  fetchAccessToken: () => Promise.resolve('token-1'),
  buildSupabaseBaseUrl: () => 'https://project.supabase.test',
}));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('submitRefundCredit', () => {
  it('calls booking-refund-credit without the X-Organization-Id header', async () => {
    const { submitRefundCredit } = await import('@/hooks/queries/useBookingRefundCredit');

    await submitRefundCredit({
      booking_id: 'b-1',
      organization_id: 'org-1',
      online_amount: 150,
      cash_amount: 50,
      retained_amount: 0,
    } as Parameters<typeof submitRefundCredit>[0]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headerNames = Object.keys(init.headers as Record<string, string>).map((name) =>
      name.toLowerCase(),
    );
    expect(url).toContain('/functions/v1/booking-refund-credit');
    expect(headerNames).toContain('authorization');
    expect(headerNames).not.toContain('x-organization-id');
  });
});
