import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703: the legacy invoice mail is hand-written HTML; it follows the
// language of the recipient too, and keeps the Dutch HTML for Dutch.

const sendMock = vi.hoisted(() => vi.fn());
const localeMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: sendMock } },
  logEmailToDB: vi.fn(),
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: localeMock,
}));

const { sendInvoiceEmail } = await import('@/lib/email/invoice');

const params = {
  to: 'ahmed@example.test',
  customerName: 'Ahmed Al-Hassan',
  invoiceNumber: 'F-2026-0042',
  bookingNumber: 'RIH-2026-0042',
  totalAmount: '€ 2.350,75',
  totalAmountValue: 2350.75,
  organizationId: 'org-1',
  pdfBuffer: Buffer.from('%PDF-1.3'),
  organization: { name: 'Reizen Al Noor', email: 'info@alnoor.test', phone: '+31 20 123 4567' },
};

beforeEach(() => {
  sendMock.mockReset().mockResolvedValue({ data: { id: 'm1' }, error: null });
  localeMock.mockReset();
});

describe('sendInvoiceEmail (legacy)', () => {
  it('writes an Arabic recipient a right-to-left mail with isolated numbers', async () => {
    localeMock.mockResolvedValue('ar');

    await sendInvoiceEmail(params);

    const payload = sendMock.mock.calls[0][0];
    expect(payload.subject).toBe('الفاتورة F-2026-0042 لحجزك');
    expect(payload.html).toContain('dir="rtl"');
    expect(payload.html).toContain('<bdi dir="ltr">RIH-2026-0042</bdi>');
    expect(payload.html).toMatch(/<bdi dir="ltr">\S*2,350\.75/);
    expect(payload.attachments[0].filename).toBe('factuur-F-2026-0042.pdf');
  });

  it('writes an English recipient an English mail with an English amount', async () => {
    localeMock.mockResolvedValue('en');

    await sendInvoiceEmail(params);

    const payload = sendMock.mock.calls[0][0];
    expect(payload.subject).toBe('Invoice F-2026-0042 for your booking');
    expect(payload.html).toContain('Dear Ahmed Al-Hassan,');
    expect(payload.html).toContain('€2,350.75');
    expect(payload.html).not.toContain('dir="rtl"');
  });

  it('keeps the Dutch text of the amount for a Dutch recipient', async () => {
    localeMock.mockResolvedValue('nl');

    await sendInvoiceEmail(params);

    expect(sendMock.mock.calls[0][0].html).toContain('€ 2.350,75');
  });
});
