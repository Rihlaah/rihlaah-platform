import { beforeEach, describe, expect, it, vi } from 'vitest';

const tables: Record<string, unknown> = {};
const sendMailMock = vi.fn();
const renderPdfMock = vi.fn();
const alertMock = vi.fn();
const balanceMock = vi.fn();

function chain(table: string) {
  const handler: ProxyHandler<object> = {
    get(_target, property) {
      if (property === 'then') {
        return (resolve: (value: unknown) => void) =>
          resolve({ data: tables[table] ?? [], error: null });
      }
      if (property === 'maybeSingle' || property === 'single') {
        return () => Promise.resolve({ data: tables[table] ?? null, error: null });
      }
      return () => new Proxy({}, handler);
    },
  };
  return new Proxy({}, handler);
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: (table: string) => chain(table) }),
}));
vi.mock('@/lib/email', () => ({ sendBrandedBookingAmendmentEmail: sendMailMock }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: alertMock }));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: async () => 'nl',
}));
vi.mock('@/lib/services/invoice/render-invoice-pdf', () => ({ renderInvoicePdf: renderPdfMock }));
vi.mock('@/lib/services/booking/booking-balance-service', () => ({
  fetchBookingBalance: balanceMock,
}));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: vi.fn().mockResolvedValue({ branding: { companyName: 'Test Reizen' } }),
}));

const TOTAL_BEFORE = 3150;
const TOTAL_AFTER = 1575;
const OMAR = { booking_pilgrim_id: 'p-omar', first_name: 'Omar', last_name: 'Haddou' };
const KARIM = { booking_pilgrim_id: 'p-karim', first_name: 'Karim', last_name: 'Ouazzani' };

function snapshot(main: typeof OMAR, email: string, total: number) {
  return {
    booking: { booking_number: 'RIH-1', trip_id: 't1', total_amount: total },
    pilgrims: [{ ...main, type: 'main', email, preferred_roomtype: 'A' }],
    pilgrim_extras: [],
  };
}

const baseInput = { bookingId: 'b-1', amendmentId: 'a-1' };

beforeEach(() => {
  vi.clearAllMocks();
  tables.bookings = {
    id: 'b-1',
    booking_number: 'RIH-1',
    organization_id: 'org-1',
    booking_pilgrims: [
      {
        id: 'p-karim',
        first_name: 'Karim',
        last_name: 'Ouazzani',
        email: 'karim@test.nl',
        type: 'main',
      },
    ],
  };
  tables.booking_amendments = {
    before_snapshot: snapshot(OMAR, 'omar@test.nl', TOTAL_BEFORE),
    after_snapshot: snapshot(KARIM, 'karim@test.nl', TOTAL_AFTER),
    result: {
      invoice_id: 'inv-1',
      credit_note_id: 'cn-1',
      added_booking_pilgrim_ids: [],
      replaced_booking_pilgrim_ids: ['p-karim'],
    },
  };
  balanceMock.mockResolvedValue({
    total_amount: 1575,
    received: 1000,
    refunded: 0,
    refund_pending: 0,
    net_paid: 1000,
    balance: 575,
  });
  renderPdfMock.mockImplementation(async (id: string) => ({
    buffer: Buffer.from(`pdf-${id}`),
    filename: `${id}.pdf`,
  }));
  sendMailMock.mockResolvedValue({ success: true, data: { data: { id: 'm1' }, error: null } });
});

describe('sendBookingAmendmentEmail', () => {
  it('C2: mails the current main booker (Karim), not the replaced one (Omar)', async () => {
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await sendBookingAmendmentEmail(baseInput);

    const call = sendMailMock.mock.calls[0]?.[0];
    expect(call.to).toBe('karim@test.nl');
    expect(call.customerName).toBe('Karim Ouazzani');
    expect(call.bookingId).toBe('b-1');
  });

  it('attaches the new invoice and the credit note', async () => {
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await sendBookingAmendmentEmail(baseInput);

    const attachments = sendMailMock.mock.calls[0]?.[0].attachments;
    expect(attachments.map((item: { filename: string }) => item.filename)).toEqual([
      'inv-1.pdf',
      'cn-1.pdf',
    ]);
  });

  it('still sends the mail, and raises an alert, when a PDF cannot be generated', async () => {
    renderPdfMock.mockImplementation(async (id: string) => {
      if (id === 'cn-1') {
        throw new Error('boom');
      }
      return { buffer: Buffer.from('x'), filename: `${id}.pdf` };
    });
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await sendBookingAmendmentEmail(baseInput);

    expect(sendMailMock.mock.calls[0]?.[0].attachments).toHaveLength(1);
    expect(alertMock).toHaveBeenCalledWith(expect.objectContaining({ bookingId: 'b-1' }));
  });

  it('builds the payment block from the link and the balance', async () => {
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await sendBookingAmendmentEmail({
      ...baseInput,
      paymentLink: { url: 'https://pay.test/1', amount: 575 },
    });

    expect(sendMailMock.mock.calls[0]?.[0].money).toEqual({
      kind: 'pay',
      paid: 1000,
      open: 575,
      paymentUrl: 'https://pay.test/1',
    });
  });

  it('builds the refund and credit blocks', async () => {
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');
    balanceMock.mockResolvedValue(null);

    await sendBookingAmendmentEmail({
      ...baseInput,
      refund: { online: 150, cash: 50, retained: 0, kept: 0 },
    });
    await sendBookingAmendmentEmail({
      ...baseInput,
      refund: { online: 0, cash: 0, retained: 0, kept: 80 },
    });

    expect(sendMailMock.mock.calls[0]?.[0].money).toEqual({
      kind: 'refund',
      amount: 200,
      online: 150,
    });
    expect(sendMailMock.mock.calls[1]?.[0].money).toEqual({ kind: 'credit', amount: 80 });
  });

  it('names the replaced person and links the complete-profile page with the token', async () => {
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await sendBookingAmendmentEmail({ ...baseInput, completionToken: 'tok-1' });

    const completion = sendMailMock.mock.calls[0]?.[0].completion;
    expect(completion.names).toEqual(['Karim Ouazzani']);
    expect(completion.url).toContain('/booking/complete-profile?token=tok-1');
  });

  it("links the website's own page when the organization has one", async () => {
    tables.sites = [{ complete_profile_url: 'https://reizen.test/gegevens' }];
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');
    await sendBookingAmendmentEmail({ ...baseInput, completionToken: 'tok-1' });
    delete tables.sites;

    const { completion } = sendMailMock.mock.calls[0][0];
    expect(completion.url).toBe('https://reizen.test/gegevens?token=tok-1');
  });

  it('has no completion block without a token', async () => {
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await sendBookingAmendmentEmail(baseInput);

    expect(sendMailMock.mock.calls[0]?.[0].completion).toBeNull();
  });

  it('refuses an unknown amendment', async () => {
    tables.booking_amendments = null;
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await expect(sendBookingAmendmentEmail(baseInput)).rejects.toThrow('Wijziging niet gevonden');
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('throws when the mail cannot be sent', async () => {
    sendMailMock.mockResolvedValue({ success: false, error: new Error('resend down') });
    const { sendBookingAmendmentEmail } =
      await import('@/lib/services/booking/amendment-mail-service');

    await expect(sendBookingAmendmentEmail(baseInput)).rejects.toThrow(
      'Kon de e-mail niet versturen',
    );
  });
});
