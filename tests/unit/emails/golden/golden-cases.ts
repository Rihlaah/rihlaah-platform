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
];
