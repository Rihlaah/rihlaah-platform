import { NextRequest } from 'next/server';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  OrganizerAuthError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #650 round 3: one PDF for the app download and the mails.
const getOrganizerInvoicePdfMock = vi.fn();

vi.mock('@/lib/services/organizer/organizer-invoice-pdf-service', () => ({
  getOrganizerInvoicePdf: getOrganizerInvoicePdfMock,
}));

const params = Promise.resolve({ bookingId: 'bk-1', invoiceId: 'inv-1' });

function request(): NextRequest {
  return new NextRequest('https://preview.test/api/organizer/bookings/bk-1/invoices/inv-1/pdf', {
    headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
  });
}

async function callRoute() {
  const { GET } =
    await import('@/app/api/organizer/bookings/[bookingId]/invoices/[invoiceId]/pdf/route');
  return GET(request(), { params });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('organizer invoice PDF route', () => {
  it('answers the rendered PDF as a download', async () => {
    getOrganizerInvoicePdfMock.mockResolvedValue({
      buffer: Buffer.from('%PDF-1.3 test'),
      filename: 'factuur-2026-0001.pdf',
    });

    const response = await callRoute();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="factuur-2026-0001.pdf"',
    );
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(Buffer.from(await response.arrayBuffer()).toString('latin1')).toBe('%PDF-1.3 test');
    expect(getOrganizerInvoicePdfMock).toHaveBeenCalledWith({
      bookingId: 'bk-1',
      invoiceId: 'inv-1',
      authHeader: 'Bearer token',
      organizationId: 'org-1',
    });
  });

  it('answers 404 for an invoice outside the organization', async () => {
    getOrganizerInvoicePdfMock.mockRejectedValue(new OrganizerNotFoundError('Invoice not found'));

    expect((await callRoute()).status).toBe(404);
  });

  it('answers 401 without a valid session', async () => {
    getOrganizerInvoicePdfMock.mockRejectedValue(new OrganizerAuthError('Unauthorized'));

    expect((await callRoute()).status).toBe(401);
  });
});
