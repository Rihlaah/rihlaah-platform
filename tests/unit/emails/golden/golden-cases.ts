import type { EmailBranding } from '@/emails/EmailLayout';

// Card #703: the e-mails as they were before the translation work. Every case
// calls one sender with fixed input; dutch-golden.test.ts renders what the
// sender hands to the mail provider and compares it with the files in
// ./dutch, which were generated from the unchanged templates of
// origin/develop (see the header of dutch-golden.test.ts).

export interface GoldenCase {
  name: string;
  send: () => Promise<unknown>;
}

export const BRANDING: EmailBranding = {
  logoUrl: 'https://cdn.rihlaah.test/logo.png',
  headerBackgroundColor: '#1F4E79',
  buttonColor: '#F4B201',
  companyName: 'Reizen Al Noor',
  companyEmail: 'info@alnoor.test',
  companyPhone: '+31 20 123 4567',
};

export const ORGANIZATION_ID = 'org-1';

export const GOLDEN_CASES: GoldenCase[] = [
  {
    name: 'payment-reminder-automatic',
    send: async () => {
      const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');
      return sendBrandedPaymentReminder({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingNumber: 'RIH-2026-0042',
        tripName: 'Umrah Ramadan 2027',
        startDate: '5 januari 2027',
        startDateIso: '2027-01-05',
        outstandingBalance: '€ 1.287,50',
        branding: BRANDING,
        organizationId: ORGANIZATION_ID,
      });
    },
  },
  {
    name: 'payment-reminder-manual',
    send: async () => {
      const { sendBrandedPaymentReminder } = await import('@/lib/email/payment-reminder');
      return sendBrandedPaymentReminder({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingNumber: 'RIH-2026-0042',
        tripName: 'Umrah Ramadan 2027',
        startDate: '5 december 2026',
        startDateIso: '2026-12-05',
        outstandingBalance: '€ 300,00',
        paymentLink: 'https://app.rihlaah.test/pay/abc',
        deadline: '48 uur',
        branding: BRANDING,
        organizationId: ORGANIZATION_ID,
      });
    },
  },
  {
    name: 'payment-failed',
    send: async () => {
      const { sendBrandedPaymentFailedEmail } = await import('@/lib/email/payment-failed');
      return sendBrandedPaymentFailedEmail({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingNumber: 'RIH-2026-0042',
        tripName: 'Umrah Ramadan 2027',
        retryLink: 'https://app.rihlaah.test/booking/retry/abc',
        branding: BRANDING,
        bookingId: 'booking-1',
        organizationId: ORGANIZATION_ID,
      });
    },
  },
  {
    name: 'payment-link',
    send: async () => {
      const { sendBrandedPaymentLinkEmail } = await import('@/lib/email/payment-link');
      return sendBrandedPaymentLinkEmail({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingNumber: 'RIH-2026-0042',
        tripName: 'Umrah Ramadan 2027',
        amount: '€ 450,00',
        paymentLink: 'https://app.rihlaah.test/pay/abc',
        branding: BRANDING,
        bookingId: 'booking-1',
        organizationId: ORGANIZATION_ID,
      });
    },
  },
  {
    name: 'refund-notice-online-and-cash',
    send: async () => {
      const { sendBrandedRefundNoticeEmail } = await import('@/lib/email/refund-notice');
      return sendBrandedRefundNoticeEmail({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingId: 'booking-1',
        bookingNumber: 'RIH-2026-0042',
        onlineAmount: 1250.5,
        cashAmount: 300,
        branding: BRANDING,
        organizationId: ORGANIZATION_ID,
      });
    },
  },
  {
    name: 'refund-notice-online-only',
    send: async () => {
      const { sendBrandedRefundNoticeEmail } = await import('@/lib/email/refund-notice');
      return sendBrandedRefundNoticeEmail({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingId: 'booking-1',
        bookingNumber: 'RIH-2026-0042',
        onlineAmount: 99,
        cashAmount: 0,
        branding: BRANDING,
        organizationId: ORGANIZATION_ID,
      });
    },
  },
  {
    name: 'payment-receipt-outstanding',
    send: async () => {
      const { sendBrandedPaymentReceipt } = await import('@/lib/email/payment-receipt');
      return sendBrandedPaymentReceipt({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingNumber: 'RIH-2026-0042',
        tripName: 'Umrah Ramadan 2027',
        paymentAmount: 500,
        paymentMethod: 'ideal',
        totalAmount: 2350.75,
        paidAmount: 500,
        outstandingAmount: 1850.75,
        paymentLink: 'https://app.rihlaah.test/pay/abc',
        branding: BRANDING,
        organizationId: ORGANIZATION_ID,
      });
    },
  },
  {
    name: 'payment-receipt-all-paid',
    send: async () => {
      const { sendBrandedPaymentReceipt } = await import('@/lib/email/payment-receipt');
      return sendBrandedPaymentReceipt({
        to: 'ahmed@example.test',
        customerName: 'Ahmed Al-Hassan',
        bookingNumber: 'RIH-2026-0042',
        tripName: 'Umrah Ramadan 2027',
        paymentAmount: 1850.75,
        paymentMethod: 'payment_link',
        totalAmount: 2350.75,
        paidAmount: 2350.75,
        outstandingAmount: 0,
        branding: BRANDING,
        organizationId: ORGANIZATION_ID,
      });
    },
  },
];
