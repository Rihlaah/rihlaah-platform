import { beforeEach, describe, expect, it, vi } from 'vitest';

interface TableResult {
  data: unknown;
  error?: unknown;
}

interface DownloadResult {
  data: Blob | null;
  error: unknown;
}

const tables: Record<string, TableResult> = {};
const download = vi.fn<(path: string) => Promise<DownloadResult>>();
const storageFrom = vi.fn((_bucket: string) => ({ download }));
const sendBrandedBookingConfirmationMock = vi.fn();
const sendAlertMock = vi.fn();

function buildQuery(table: string) {
  const result = tables[table] ?? { data: null };
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'or']) {
    chain[method] = () => chain;
  }
  chain.single = () => Promise.resolve(result);
  chain.maybeSingle = () => Promise.resolve(result);
  chain.then = (resolve: (value: TableResult) => unknown) => resolve(result);
  return chain;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => buildQuery(table),
    storage: { from: storageFrom },
  }),
}));
vi.mock('@/lib/email', () => ({
  sendBrandedBookingConfirmation: sendBrandedBookingConfirmationMock,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: sendAlertMock }));
vi.mock('@/lib/repositories/person-type-settings-repository', () => ({
  fetchPersonTypesForTrip: vi.fn().mockResolvedValue([]),
}));

const ORGANIZATION_ID = 'org-1';
const BOOKING_ID = 'b-1';
const FIVE_MB = 5_242_880;
const PDF_HEADER = '%PDF-1.7\n';
const input = {
  bookingId: BOOKING_ID,
  token: 'tok',
  organizationId: ORGANIZATION_ID,
  branding: { companyName: 'Test Reizen' },
};

function seedBooking() {
  tables.bookings = {
    data: {
      id: BOOKING_ID,
      booking_number: 'RIH-1',
      total_amount: 1000,
      deposit_amount: null,
      discount_amount: 0,
      payment_method: 'full',
      payment_provider: 'stripe',
      room_selection: [],
      extras_selection: [],
      person_types_snapshot: null,
      trip: { id: 'trip-1', trip_name: 'Hajj', start_date: '2026-06-01', end_date: '2026-06-15' },
      discount_code: null,
    },
  };
  tables.booking_pilgrims = {
    data: [
      { id: 'p-1', first_name: 'A', last_name: 'B', email: 'test@example.test', type: 'main' },
    ],
  };
  tables.booking_payments = { data: [] };
}

function seedAttachmentRow(overrides: Record<string, unknown> = {}) {
  tables.email_attachments = {
    data: {
      storage_path: `${ORGANIZATION_ID}/reisgids.pdf`,
      file_name: 'Reisgids Test Reizen.pdf',
      content_type: 'application/pdf',
      size_bytes: 1200,
      ...overrides,
    },
  };
}

function pdfBlob(text = `${PDF_HEADER}body`): Blob {
  return new Blob([text], { type: 'application/pdf' });
}

async function sendAndCapture() {
  const { sendBookingConfirmation } =
    await import('@/lib/services/internal/internal-booking-confirmation-service');
  const result = await sendBookingConfirmation(input);
  return { result, sent: sendBrandedBookingConfirmationMock.mock.calls[0][0] };
}

function expectFailureAlert(reason: string) {
  expect(sendAlertMock).toHaveBeenCalledTimes(1);
  expect(sendAlertMock).toHaveBeenCalledWith(
    expect.objectContaining({
      severity: 'P3',
      eventKey: 'email.booking-confirmation.attachment-failed',
      bookingId: BOOKING_ID,
      organizationId: ORGANIZATION_ID,
      context: expect.objectContaining({ reason }),
    }),
  );
}

beforeEach(() => {
  for (const key of Object.keys(tables)) {
    delete tables[key];
  }
  download.mockReset();
  storageFrom.mockClear();
  sendAlertMock.mockReset().mockResolvedValue(undefined);
  sendBrandedBookingConfirmationMock.mockReset().mockResolvedValue({ success: true });
  seedBooking();
});

describe('sendBookingConfirmation attachment', () => {
  it('attaches the organization PDF under its file name', async () => {
    seedAttachmentRow();
    download.mockResolvedValue({ data: pdfBlob(), error: null });

    const { result, sent } = await sendAndCapture();

    expect(result.success).toBe(true);
    expect(storageFrom).toHaveBeenCalledWith('email-attachments');
    expect(download).toHaveBeenCalledWith(`${ORGANIZATION_ID}/reisgids.pdf`);
    expect(sent.attachments).toHaveLength(1);
    expect(sent.attachments[0].filename).toBe('Reisgids Test Reizen.pdf');
    expect(sent.attachments[0].contentType).toBe('application/pdf');
    expect(Buffer.isBuffer(sent.attachments[0].content)).toBe(true);
    expect(sent.attachments[0].content.toString()).toBe(`${PDF_HEADER}body`);
    expect(sendAlertMock).not.toHaveBeenCalled();
  });

  it('leaves the email unchanged when the organization has no attachment', async () => {
    tables.email_attachments = { data: null };

    const { sent } = await sendAndCapture();

    expect(sent.attachments).toBeUndefined();
    expect(download).not.toHaveBeenCalled();
    expect(sendAlertMock).not.toHaveBeenCalled();
  });

  it('sends without attachment and alerts when the file is missing', async () => {
    seedAttachmentRow();
    download.mockResolvedValue({
      data: null,
      error: {
        name: 'StorageApiError',
        message: 'Object not found',
        status: 400,
        statusCode: '404',
      },
    });

    const { result, sent } = await sendAndCapture();

    expect(result.success).toBe(true);
    expect(sent.attachments).toBeUndefined();
    expectFailureAlert('file_missing');
  });

  it('sends without attachment and alerts when the download fails', async () => {
    seedAttachmentRow();
    download.mockRejectedValue(new Error('network down'));

    const { sent } = await sendAndCapture();

    expect(sent.attachments).toBeUndefined();
    expectFailureAlert('download_failed');
  });

  it('sends without attachment and alerts when the lookup fails', async () => {
    tables.email_attachments = { data: null, error: { message: 'permission denied' } };

    const { sent } = await sendAndCapture();

    expect(sent.attachments).toBeUndefined();
    expect(download).not.toHaveBeenCalled();
    expectFailureAlert('lookup_failed');
  });

  it('sends without attachment and alerts when the file is over 5 MB', async () => {
    seedAttachmentRow();
    download.mockResolvedValue({ data: pdfBlob(PDF_HEADER + 'x'.repeat(FIVE_MB)), error: null });

    const { sent } = await sendAndCapture();

    expect(sent.attachments).toBeUndefined();
    expectFailureAlert('too_large');
  });

  it('does not download when the row already says it is over 5 MB', async () => {
    seedAttachmentRow({ size_bytes: FIVE_MB + 1 });

    const { sent } = await sendAndCapture();

    expect(sent.attachments).toBeUndefined();
    expect(download).not.toHaveBeenCalled();
    expectFailureAlert('too_large');
  });

  it('sends without attachment and alerts when the row is not a PDF', async () => {
    seedAttachmentRow({ content_type: 'image/png' });

    const { sent } = await sendAndCapture();

    expect(sent.attachments).toBeUndefined();
    expect(download).not.toHaveBeenCalled();
    expectFailureAlert('not_pdf');
  });

  it('sends without attachment and alerts when the file content is not a PDF', async () => {
    seedAttachmentRow();
    download.mockResolvedValue({ data: new Blob(['<html>'], { type: 'text/html' }), error: null });

    const { sent } = await sendAndCapture();

    expect(sent.attachments).toBeUndefined();
    expectFailureAlert('not_pdf');
  });

  it('alerts only after the email is sent', async () => {
    seedAttachmentRow();
    download.mockRejectedValue(new Error('network down'));
    const order: string[] = [];
    sendBrandedBookingConfirmationMock.mockImplementation(async () => {
      order.push('email');
      return { success: true };
    });
    sendAlertMock.mockImplementation(async () => {
      order.push('alert');
    });

    await sendAndCapture();

    expect(order).toEqual(['email', 'alert']);
  });
});

describe('the complete-profile link of the confirmation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedBooking();
    tables.email_attachments = { data: null };
    sendBrandedBookingConfirmationMock.mockResolvedValue({ success: true });
  });

  it('is our own page for an organization without a page on its website', async () => {
    tables.sites = { data: [] };
    const { sent } = await sendAndCapture();
    expect(sent.portalLink).toMatch(/\/booking\/complete-profile\?token=tok$/);
  });

  it("is the website's page when the organization has one", async () => {
    tables.sites = { data: [{ complete_profile_url: 'https://reizen.test/gegevens' }] };
    const { sent } = await sendAndCapture();
    expect(sent.portalLink).toBe('https://reizen.test/gegevens?token=tok');
  });
});
