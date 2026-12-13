import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMailMock = vi.fn();
const bookingRow = {
  id: 'b-1',
  booking_number: 'RIH-9',
  organization_id: 'org-1',
  booking_pilgrims: [
    { id: 'p-1', first_name: 'Fatima', last_name: 'Amrani', email: 'fatima@test.nl', type: 'main' },
    {
      id: 'p-2',
      first_name: 'Samira',
      last_name: 'Amrani',
      email: 'samira@test.nl',
      type: 'companion',
    },
  ],
};

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: bookingRow, error: null }) }),
      }),
    }),
  }),
}));
vi.mock('@/lib/email', () => ({ sendBrandedRefundNoticeEmail: sendMailMock }));
vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: vi.fn().mockResolvedValue({ branding: { companyName: 'Test Reizen' } }),
}));

beforeEach(() => {
  sendMailMock.mockReset();
  sendMailMock.mockResolvedValue({ success: true, data: { data: { id: 'm' }, error: null } });
});

describe('sendRefundNoticeEmail', () => {
  it('B4: sends 150 online and 50 cash to the main booker only', async () => {
    const { sendRefundNoticeEmail } = await import('@/lib/services/booking/refund-notice-service');

    await sendRefundNoticeEmail({ bookingId: 'b-1', onlineAmount: 150, cashAmount: 50 });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock.mock.calls[0]?.[0]).toMatchObject({
      to: 'fatima@test.nl',
      onlineAmount: 150,
      cashAmount: 50,
      bookingId: 'b-1',
    });
  });

  it('refuses a notice without any refunded amount', async () => {
    const { sendRefundNoticeEmail } = await import('@/lib/services/booking/refund-notice-service');

    await expect(
      sendRefundNoticeEmail({ bookingId: 'b-1', onlineAmount: 0, cashAmount: 0 }),
    ).rejects.toThrow('geen terugbetaling');
    expect(sendMailMock).not.toHaveBeenCalled();
  });
});
