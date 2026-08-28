import { NextRequest } from 'next/server';

import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Card #161 / part B: `OrganizerDatabaseError` is constructed with the raw
 * Postgrest `error.message` baked in (e.g. `Statistics query failed: ...`).
 * These routes must never let that string reach the client — only a
 * generic message — while still logging the detail server-side via
 * `console.error` (api-supabase.md).
 */

const RAW_DB_DETAIL = 'duplicate key value violates unique constraint "bookings_pkey"';

function makeGetRequest(url: string): NextRequest {
  return new NextRequest(url, {
    headers: { authorization: 'Bearer test-token', 'x-organization-id': 'org-1' },
  });
}

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe('organizer routes never leak OrganizerDatabaseError.message to the client', () => {
  it('statistieken: returns a generic message and logs the raw error server-side', async () => {
    const { OrganizerDatabaseError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    vi.doMock('@/lib/services/organizer/organizer-statistics-service', () => ({
      getOrganizerStatistics: vi
        .fn()
        .mockRejectedValue(new OrganizerDatabaseError(`Statistics query failed: ${RAW_DB_DETAIL}`)),
    }));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { GET } = await import('@/app/api/organizer/statistieken/route');
    const res = await GET(
      makeGetRequest(
        'https://preview.test/api/organizer/statistieken?start_date=2026-01-01&end_date=2026-01-31',
      ),
    );
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.error).not.toContain(RAW_DB_DETAIL);
    expect(body).toEqual({ error: 'Internal server error' });
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('dashboard-trips: returns a generic message and logs the raw error server-side', async () => {
    const { OrganizerDatabaseError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    vi.doMock('@/lib/services/organizer/organizer-dashboard-trips-service', () => ({
      getOrganizerDashboardTrips: vi
        .fn()
        .mockRejectedValue(
          new OrganizerDatabaseError(`Dashboard trips query failed: ${RAW_DB_DETAIL}`),
        ),
    }));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { GET } = await import('@/app/api/organizer/dashboard-trips/route');
    const res = await GET(makeGetRequest('https://preview.test/api/organizer/dashboard-trips'));
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.error).not.toContain(RAW_DB_DETAIL);
    expect(body).toEqual({ error: 'Internal server error' });
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('invoice (GET): returns a generic message and logs the raw error server-side', async () => {
    const { OrganizerDatabaseError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    vi.doMock('@/lib/services/organizer/organizer-invoice-service', () => ({
      getInvoiceData: vi
        .fn()
        .mockRejectedValue(new OrganizerDatabaseError(`Invoice query failed: ${RAW_DB_DETAIL}`)),
      updateInvoiceNumber: vi.fn(),
    }));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { GET } = await import('@/app/api/organizer/bookings/[bookingId]/invoice/route');
    const res = await GET(
      makeGetRequest('https://preview.test/api/organizer/bookings/b-1/invoice'),
      {
        params: Promise.resolve({ bookingId: 'b-1' }),
      },
    );
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.error).not.toContain(RAW_DB_DETAIL);
    expect(body).toEqual({ error: 'Internal server error' });
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('invoices (list): returns a generic message and logs the raw error server-side', async () => {
    const { OrganizerDatabaseError } =
      await import('@/lib/services/organizer/organizer-service-errors');
    vi.doMock('@/lib/services/organizer/organizer-invoice-service', () => ({
      listInvoices: vi
        .fn()
        .mockRejectedValue(new OrganizerDatabaseError(`Failed to list invoices: ${RAW_DB_DETAIL}`)),
    }));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { GET } = await import('@/app/api/organizer/bookings/[bookingId]/invoices/route');
    const res = await GET(
      makeGetRequest('https://preview.test/api/organizer/bookings/b-1/invoices'),
      {
        params: Promise.resolve({ bookingId: 'b-1' }),
      },
    );
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body.error).not.toContain(RAW_DB_DETAIL);
    expect(body).toEqual({ error: 'Internal server error' });
    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
