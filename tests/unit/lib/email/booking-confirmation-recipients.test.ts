import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BRANDING } from '../../emails/golden/golden-cases';

// Card #703: the booker reads the confirmation in their language, the copy
// for the organisation in the language of the organisation's address. When the
// two differ the organisation gets a second mail; never one mixed mail.

const sendMock = vi.hoisted(() => vi.fn());
const logMock = vi.hoisted(() => vi.fn());
const localeMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: sendMock } },
  logEmailToDB: logMock,
}));
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: localeMock,
}));

const { sendBrandedBookingConfirmation } = await import('@/lib/email/booking-confirmation');

const BOOKER = 'ahmed@example.test';

function confirmation(extra: Record<string, unknown> = {}) {
  return sendBrandedBookingConfirmation({
    to: BOOKER,
    customerName: null,
    bookingNumber: 'RIH-2026-0042',
    tripName: null,
    startDate: 'Niet opgegeven',
    endDate: 'Niet opgegeven',
    startDateValue: null,
    endDateValue: null,
    lines: [],
    totalAmount: 100,
    portalLink: 'https://app.rihlaah.test/portal',
    branding: BRANDING,
    organizationId: 'org-1',
    ...extra,
  });
}

function localeByAddress(map: Record<string, string>) {
  localeMock.mockImplementation(async ({ email }: { email: string }) => map[email] ?? 'nl');
}

beforeEach(() => {
  sendMock.mockReset().mockResolvedValue({ data: { id: 'mail-1' }, error: null });
  logMock.mockReset();
  localeMock.mockReset();
});

describe('sendBrandedBookingConfirmation recipients', () => {
  it('sends one mail with the organisation in cc when both read the same language', async () => {
    localeByAddress({ [BOOKER]: 'en', [BRANDING.companyEmail]: 'en' });

    await confirmation();

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock.mock.calls[0][0]).toMatchObject({ to: [BOOKER], cc: [BRANDING.companyEmail] });
  });

  it('sends the organisation its own mail in its own language when it differs', async () => {
    localeByAddress({ [BOOKER]: 'ar', [BRANDING.companyEmail]: 'nl' });

    await confirmation();

    expect(sendMock).toHaveBeenCalledTimes(2);
    const [booker, organisation] = sendMock.mock.calls.map(([payload]) => payload);
    expect(booker).toMatchObject({ to: [BOOKER], cc: undefined });
    expect(booker.subject).toBe('تأكيد الحجز: الرحلة (RIH-2026-0042)');
    expect(organisation).toMatchObject({ to: [BRANDING.companyEmail], cc: undefined });
    expect(organisation.subject).toBe('Boeking Bevestigd: Reis (RIH-2026-0042)');
  });

  it('logs one mail, in the language of the booker', async () => {
    localeByAddress({ [BOOKER]: 'ar', [BRANDING.companyEmail]: 'nl' });

    await confirmation();

    expect(logMock).toHaveBeenCalledTimes(1);
    expect(logMock).toHaveBeenCalledWith(
      expect.objectContaining({ email: BOOKER, locale: 'ar', organizationId: 'org-1' }),
    );
  });

  it('sends no copy when the organisation is not in cc', async () => {
    localeByAddress({ [BOOKER]: 'en' });

    await confirmation({ ccOrganization: false });

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock.mock.calls[0][0].cc).toBeUndefined();
  });

  it('still reports success when the copy for the organisation fails', async () => {
    localeByAddress({ [BOOKER]: 'en', [BRANDING.companyEmail]: 'nl' });
    sendMock
      .mockResolvedValueOnce({ data: { id: 'mail-1' }, error: null })
      .mockRejectedValueOnce(new Error('provider down'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await confirmation();

    expect(result.success).toBe(true);
    consoleError.mockRestore();
  });

  it('writes a missing name and trip in the language of the recipient', async () => {
    localeByAddress({ [BOOKER]: 'en', [BRANDING.companyEmail]: 'en' });

    await confirmation();

    const { subject } = sendMock.mock.calls[0][0];
    expect(subject).toBe('Booking confirmed: Trip (RIH-2026-0042)');
  });
});
