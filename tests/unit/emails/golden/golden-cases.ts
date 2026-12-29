import type { BookingLine } from '@/emails/BookingConfirmationEmail';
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

export const SENDER_LOAD_TIMEOUT_MS = 60_000;

/**
 * Loads every sender once. The cases import their sender when they run, so the first case of each
 * sender would pay for its whole module graph inside the 5 s test timeout; a hook has its own.
 */
export async function loadGoldenSenders(): Promise<void> {
  await Promise.all([
    import('@/lib/email/account-activation'),
    import('@/lib/email/activation-reminder'),
    import('@/lib/email/booking-amendment'),
    import('@/lib/email/booking-cancellation'),
    import('@/lib/email/booking-confirmation'),
    import('@/lib/email/guide-activation'),
    import('@/lib/email/guide-added'),
    import('@/lib/email/hajj-allocation'),
    import('@/lib/email/hajj-package-request'),
    import('@/lib/email/hajj-prices-known'),
    import('@/lib/email/hajj-registration'),
    import('@/lib/email/invoice'),
    import('@/lib/email/passport-expiry'),
    import('@/lib/email/payment-failed'),
    import('@/lib/email/payment-link'),
    import('@/lib/email/payment-receipt'),
    import('@/lib/email/payment-reminder'),
    import('@/lib/email/profile-reminder'),
    import('@/lib/email/refund-notice'),
  ]);
}

function packageRequest(step: 'package_check' | 'details', reminder: boolean, missing?: string[]) {
  return async () => {
    const { sendHajjPackageRequest } = await import('@/lib/email/hajj-package-request');
    return sendHajjPackageRequest({
      to: 'ahmed@example.test',
      organizationId: ORGANIZATION_ID,
      props: {
        branding: BRANDING,
        contactName: 'Ahmed Al-Hassan',
        registrationNumber: 'HJ-2027-0042',
        seasonLabel: 'Hadj 2027',
        packageUrl: 'https://app.rihlaah.test/hadj/al-noor/2027/pakket?token=abc',
        step,
        reminder,
      },
      missing: missing && (() => missing),
    });
  };
}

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
  ...bookingConfirmationCases(),
  ...bookingCancellationCases(),
  ...bookingAmendmentCases(),
  ...invoiceCases(),
  ...accountMailCases(),
];

function bookingConfirmationCases(): GoldenCase[] {
  const lines: BookingLine[] = [
    { description: 'Basis - Tweepersoonskamer', quantity: 2, unitPrice: 1000, total: 2000 },
    { description: 'Kind - Tweepersoonskamer', quantity: 1, unitPrice: 500.75, total: 500.75 },
    {
      description: 'Korting: ZOMER',
      quantity: 1,
      unitPrice: -150,
      total: -150,
      kind: 'discount',
      reference: 'ZOMER',
    },
  ];
  const base = {
    to: 'ahmed@example.test',
    customerName: 'Ahmed Al-Hassan',
    bookingNumber: 'RIH-2026-0042',
    tripName: 'Umrah Ramadan 2027',
    startDate: '5 januari 2027',
    endDate: '19 januari 2027',
    startDateValue: '2027-01-05',
    endDateValue: '2027-01-19',
    totalAmount: 2350.75,
    portalLink: 'https://app.rihlaah.test/booking/complete-profile?token=abc',
    branding: BRANDING,
    organizationId: ORGANIZATION_ID,
    lines,
  };
  const send = (extra: Record<string, unknown>) => async () => {
    const { sendBrandedBookingConfirmation } = await import('@/lib/email/booking-confirmation');
    return sendBrandedBookingConfirmation({ ...base, ...extra });
  };
  return [
    {
      name: 'booking-confirmation-online-deposit',
      send: send({ totalPaid: 500, outstandingBalance: 1850.75 }),
    },
    {
      name: 'booking-confirmation-online-paid',
      send: send({ totalPaid: 2350.75, outstandingBalance: 0 }),
    },
    {
      name: 'booking-confirmation-office-deposit',
      send: send({
        isCashPayment: true,
        totalPaid: 0,
        outstandingBalance: 2350.75,
        officeDeposit: { percentage: 12.5, amount: 293.84 },
      }),
    },
    {
      name: 'booking-confirmation-office-without-deposit',
      send: send({ isCashPayment: true, totalPaid: 100, outstandingBalance: 2250.75 }),
    },
    {
      name: 'booking-confirmation-without-prices',
      send: send({
        lines: [
          {
            description: 'Umrah Ramadan 2027 - Reizigers',
            quantity: 3,
            kind: 'travellers',
            reference: 'Umrah Ramadan 2027',
          },
        ],
        depositAmount: 500,
        outstandingAmount: 1850.75,
      }),
    },
    {
      name: 'booking-confirmation-legacy',
      send: async () => {
        const { sendBookingConfirmation } = await import('@/lib/email/booking-confirmation');
        return sendBookingConfirmation({
          to: 'ahmed@example.test',
          bookingDetails: {
            customerName: 'Ahmed Al-Hassan',
            bookingNumber: 'RIH-2026-0042',
            tripName: 'Umrah Ramadan 2027',
            startDate: '5 januari 2027',
            endDate: '19 januari 2027',
            pilgrimCount: 3,
            totalAmount: 2350.75,
            depositAmount: 500,
            outstandingAmount: 1850.75,
          },
          organization: {
            name: 'Reizen Al Noor',
            email: 'info@alnoor.test',
            phone: '+31 20 123 4567',
          },
          organizationId: ORGANIZATION_ID,
        });
      },
    },
  ];
}

function bookingCancellationCases(): GoldenCase[] {
  const cancel = (refundDetails: Record<string, unknown>) => async () => {
    const { sendBrandedBookingCancellationEmail } =
      await import('@/lib/email/booking-cancellation');
    return sendBrandedBookingCancellationEmail({
      to: 'ahmed@example.test',
      customerName: 'Ahmed Al-Hassan',
      bookingNumber: 'RIH-2026-0042',
      refundDetails: refundDetails as { total: number; stripe: number; cash: number },
      branding: BRANDING,
      organizationId: ORGANIZATION_ID,
    });
  };
  return [
    { name: 'booking-cancellation-no-refund', send: cancel({ total: 0, stripe: 0, cash: 0 }) },
    {
      name: 'booking-cancellation-online-done',
      send: cancel({ total: 500, stripe: 500, cash: 0 }),
    },
    {
      name: 'booking-cancellation-online-pending',
      send: cancel({ total: 500, stripe: 500, cash: 0, pending: true }),
    },
    { name: 'booking-cancellation-cash', send: cancel({ total: 250.5, stripe: 0, cash: 250.5 }) },
    {
      name: 'booking-cancellation-mixed-done',
      send: cancel({ total: 750.5, stripe: 500, cash: 250.5 }),
    },
    {
      name: 'booking-cancellation-mixed-pending',
      send: cancel({ total: 750.5, stripe: 500, cash: 250.5, pending: true }),
    },
  ];
}

function bookingAmendmentCases(): GoldenCase[] {
  const diff = {
    tripChange: {
      from: 'Umrah Ramadan 2027 (5 januari 2027 - 19 januari 2027)',
      to: 'Umrah Sjawwal 2027 (2 februari 2027 - 16 februari 2027)',
    },
    rows: [
      { category: 'person', label: 'Persoon toegevoegd', was: '-', now: 'Fatima Al-Hassan' },
      { category: 'room', label: 'Kamer Ahmed Al-Hassan', was: 'Quad', now: 'Double' },
      { category: 'fee', label: 'Wijzigingskosten', was: '€ 0,00', now: '€ 25,00' },
    ],
    total: { from: 3150, to: 5240.5 },
  };
  const amend = (extra: Record<string, unknown>) => async () => {
    const { sendBrandedBookingAmendmentEmail } = await import('@/lib/email/booking-amendment');
    return sendBrandedBookingAmendmentEmail({
      to: 'ahmed@example.test',
      customerName: 'Ahmed Al-Hassan',
      bookingId: 'booking-1',
      bookingNumber: 'RIH-2026-0042',
      diff,
      money: null,
      completion: null,
      attachments: [],
      branding: BRANDING,
      organizationId: ORGANIZATION_ID,
      ...extra,
    } as never);
  };
  return [
    {
      name: 'booking-amendment-pay-with-completion',
      send: amend({
        money: {
          kind: 'pay',
          paid: 3150,
          open: 2090.5,
          paymentUrl: 'https://app.rihlaah.test/pay/x',
        },
        completion: {
          names: ['Fatima Al-Hassan', 'Yusuf Al-Hassan'],
          url: 'https://app.rihlaah.test/booking/complete-profile?token=t',
        },
      }),
    },
    {
      name: 'booking-amendment-pay-without-paid',
      send: amend({
        money: { kind: 'pay', paid: null, open: 90, paymentUrl: null },
        diff: { ...diff, tripChange: null },
      }),
    },
    {
      name: 'booking-amendment-refund',
      send: amend({
        money: { kind: 'refund', amount: 120.25, online: 120.25 },
        diff: { ...diff, tripChange: null },
      }),
    },
    {
      name: 'booking-amendment-credit',
      send: amend({ money: { kind: 'credit', amount: 75 }, diff: { ...diff, tripChange: null } }),
    },
  ];
}

function invoiceCases(): GoldenCase[] {
  const lines = [
    { description: 'Basis - Tweepersoonskamer', quantity: 2, unitPrice: 1000, total: 2000 },
    { description: 'Visum', quantity: 1, unitPrice: 350.75, total: 350.75 },
  ];
  const branded = (extra: Record<string, unknown>) => async () => {
    const { sendBrandedInvoiceEmail } = await import('@/lib/email/invoice');
    return sendBrandedInvoiceEmail({
      to: 'ahmed@example.test',
      customerName: 'Ahmed Al-Hassan',
      invoiceNumber: 'F-2026-0042',
      invoiceDate: '14-12-2026',
      invoiceDateValue: '2026-12-14',
      bookingNumber: 'RIH-2026-0042',
      lines,
      totalAmount: 2350.75,
      pdfBuffer: Buffer.from('%PDF-1.3'),
      branding: BRANDING,
      organizationId: ORGANIZATION_ID,
      ...extra,
    } as never);
  };
  return [
    { name: 'invoice-branded', send: branded({}) },
    {
      name: 'invoice-credit-note',
      send: branded({
        isCreditNote: true,
        invoiceNumber: 'C-2026-0007',
        originalInvoiceNumber: 'F-2026-0042',
      }),
    },
    {
      name: 'invoice-legacy',
      send: async () => {
        const { sendInvoiceEmail } = await import('@/lib/email/invoice');
        return sendInvoiceEmail({
          to: 'ahmed@example.test',
          customerName: 'Ahmed Al-Hassan',
          invoiceNumber: 'F-2026-0042',
          bookingNumber: 'RIH-2026-0042',
          totalAmount: '€ 2.350,75',
          totalAmountValue: 2350.75,
          pdfBuffer: Buffer.from('%PDF-1.3'),
          organization: {
            name: 'Reizen Al Noor',
            email: 'info@alnoor.test',
            phone: '+31 20 123 4567',
          },
          organizationId: ORGANIZATION_ID,
        } as never);
      },
    },
  ];
}

function accountMailCases(): GoldenCase[] {
  const activation = (extra: Record<string, unknown>) => async () => {
    const { sendBrandedActivationEmail } = await import('@/lib/email/account-activation');
    return sendBrandedActivationEmail({
      to: 'fatima@example.test',
      firstName: 'Fatima',
      activationLink: 'https://app.rihlaah.test/activate?token=abc',
      branding: BRANDING,
      organizationId: ORGANIZATION_ID,
      isOrganizer: false,
      ...extra,
    } as never);
  };
  const reminder = (daysUntilTrip: number) => async () => {
    const { sendBrandedActivationReminder } = await import('@/lib/email/activation-reminder');
    return sendBrandedActivationReminder({
      to: 'fatima@example.test',
      firstName: 'Fatima',
      tripName: 'Umrah Ramadan 2027',
      loginLink: 'https://app.rihlaah.test/login',
      daysUntilTrip,
      branding: BRANDING,
      organizationId: ORGANIZATION_ID,
    } as never);
  };
  const profile = (expiresInHours: number) => async () => {
    const { sendBrandedProfileReminder } = await import('@/lib/email/profile-reminder');
    return sendBrandedProfileReminder({
      to: 'fatima@example.test',
      customerName: 'Fatima Al-Hassan',
      bookingNumber: 'RIH-2026-0042',
      completionLink: 'https://app.rihlaah.test/booking/complete-profile?token=abc',
      expiresInHours,
      branding: BRANDING,
      organizationId: ORGANIZATION_ID,
    } as never);
  };
  const passport = (extra: Record<string, unknown>) => async () => {
    const { sendBrandedPassportExpiryAlert } = await import('@/lib/email/passport-expiry');
    return sendBrandedPassportExpiryAlert({
      to: 'ahmed@example.test',
      pilgrimName: 'Ahmed Al-Hassan',
      tripName: 'Umrah Ramadan 2027',
      passportExpiryDate: '1 maart 2027',
      requiredExpiryDate: '5 juli 2027',
      branding: BRANDING,
      organizationId: ORGANIZATION_ID,
      ...extra,
    } as never);
  };
  const dates = {
    tripStartDate: '5 januari 2027',
    tripStartDateValue: '2027-01-05',
    tripEndDate: '19 januari 2027',
    tripEndDateValue: '2027-01-19',
  };
  const link = 'https://app.rihlaah.test/passport?token=abc';
  return [
    {
      name: 'account-activation-pilgrim-trip',
      send: activation({ tripName: 'Umrah Ramadan 2027', ...dates }),
    },
    { name: 'account-activation-pilgrim-no-trip', send: activation({}) },
    { name: 'account-activation-organizer', send: activation({ isOrganizer: true }) },
    {
      name: 'account-activation-legacy',
      send: async () => {
        const { sendActivationEmail } = await import('@/lib/email/account-activation');
        return sendActivationEmail({
          to: 'fatima@example.test',
          firstName: 'Fatima',
          tripName: 'Umrah Ramadan 2027',
          activationLink: 'https://app.rihlaah.test/activate?token=abc',
          organization: {
            name: 'Reizen Al Noor',
            email: 'info@alnoor.test',
            phone: '+31 20 123 4567',
          },
          organizationId: ORGANIZATION_ID,
        } as never);
      },
    },
    {
      name: 'guide-activation',
      send: async () => {
        const { sendBrandedGuideActivationEmail } = await import('@/lib/email/guide-activation');
        return sendBrandedGuideActivationEmail({
          to: 'guide@example.test',
          firstName: 'Yusuf',
          activationLink: 'https://app.rihlaah.test/activate?token=abc',
          branding: BRANDING,
          organizationId: ORGANIZATION_ID,
        });
      },
    },
    { name: 'activation-reminder-today', send: reminder(0) },
    { name: 'activation-reminder-tomorrow', send: reminder(1) },
    { name: 'activation-reminder-days', send: reminder(5) },
    {
      name: 'guide-added',
      send: async () => {
        const { sendBrandedGuideAddedEmail } = await import('@/lib/email/guide-added');
        return sendBrandedGuideAddedEmail({
          to: 'guide@example.test',
          firstName: 'Yusuf',
          organizationName: 'Reizen Al Noor',
          branding: BRANDING,
          organizationId: ORGANIZATION_ID,
        });
      },
    },
    { name: 'profile-reminder-urgent', send: profile(10) },
    { name: 'profile-reminder-warning', send: profile(30) },
    { name: 'profile-reminder-plain', send: profile(100) },
    { name: 'passport-expiry-alert', send: passport({}) },
    {
      name: 'passport-expiry-reminder-with-link',
      send: passport({ variant: 'reminder', updateLink: link, linkExpiresText: 'over 14 dagen' }),
    },
    {
      name: 'passport-expiry-dependent-alert-with-link',
      send: passport({ mainBookerName: 'Hassan Al-Hassan', updateLink: link }),
    },
    {
      name: 'passport-expiry-dependent-reminder',
      send: passport({ mainBookerName: 'Hassan Al-Hassan', variant: 'reminder' }),
    },
    {
      name: 'hajj-registration-confirmation',
      send: async () => {
        const { sendHajjRegistrationConfirmation } = await import('@/lib/email/hajj-registration');
        return sendHajjRegistrationConfirmation({
          to: 'ahmed@example.test',
          organizationId: ORGANIZATION_ID,
          props: {
            branding: BRANDING,
            contactName: 'Ahmed Al-Hassan',
            registrationNumber: 'HJ-2027-0042',
            seasonLabel: 'Hadj 2027',
            hijriYear: 1448,
            companionsLabel: '2 medereizigers',
            companionCount: 2,
            nextStepUrl: 'https://app.rihlaah.test/hadj/2027#na-aanmelding',
          } as never,
        });
      },
    },
    {
      name: 'hajj-allocation',
      send: async () => {
        const { sendHajjAllocation } = await import('@/lib/email/hajj-allocation');
        return sendHajjAllocation({
          to: 'ahmed@example.test',
          organizationId: ORGANIZATION_ID,
          props: {
            branding: BRANDING,
            contactName: 'Ahmed Al-Hassan',
            registrationNumber: 'HJ-2027-0042',
            tripName: 'Hadj mei 2027',
            startDate: '2027-05-10',
            endDate: '2027-06-01',
            travellerNames: ['Ahmed Al-Hassan', 'Fatima Al-Hassan'],
          },
        });
      },
    },
    { name: 'hajj-package-request', send: packageRequest('package_check', false) },
    { name: 'hajj-package-reminder', send: packageRequest('package_check', true) },
    { name: 'hajj-details-request', send: packageRequest('details', false) },
    { name: 'hajj-details-reminder', send: packageRequest('details', true) },
    {
      name: 'hajj-details-missing',
      send: packageRequest('details', false, ['Fatima Al-Hassan: pasfoto', 'Adres: postcode']),
    },
    {
      name: 'hajj-prices-known',
      send: async () => {
        const { sendHajjPricesKnown } = await import('@/lib/email/hajj-prices-known');
        return sendHajjPricesKnown({
          to: 'ahmed@example.test',
          organizationId: ORGANIZATION_ID,
          props: {
            branding: BRANDING,
            seasonLabel: 'Hadj mei 2027',
            pageUrl: 'https://app.rihlaah.test/hadj/al-noor/2027',
          },
        });
      },
    },
    {
      name: 'hajj-progress-link',
      send: async () => {
        const { sendHajjProgressLink } = await import('@/lib/email/hajj-progress-link');
        return sendHajjProgressLink({
          to: 'ahmed@example.test',
          organizationId: ORGANIZATION_ID,
          props: {
            branding: BRANDING,
            seasonLabel: 'Hadj 2027',
            progressUrl: 'https://app.rihlaah.test/hadj/2027#verder=4.1-2-3',
          } as never,
        });
      },
    },
  ];
}
