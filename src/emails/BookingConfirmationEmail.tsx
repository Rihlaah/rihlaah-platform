import * as React from 'react';

import { Column, Hr, Row, Section, Text } from '@react-email/components';

import { formatDepositPercentage, type OfficeDeposit } from '@/lib/utils/office-payment-deposit';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface BookingLine {
  description: string;
  quantity: number;
  unitPrice?: number;
  total?: number;
}

interface BookingConfirmationEmailProps {
  // Customer Info
  customerName: string;

  // Booking Details
  bookingNumber: string;
  tripName: string;
  startDate: string;
  endDate: string;

  // Booking Lines (rooms + extras)
  lines: BookingLine[];

  // Totals
  totalAmount: number;
  totalPaid?: number; // NEW: Actual total paid amount (sum of all successful payments)
  outstandingBalance?: number; // NEW: Actual outstanding balance (totalAmount - totalPaid)
  depositAmount?: number; // DEPRECATED: Keep for backwards compatibility
  outstandingAmount?: number; // DEPRECATED: Keep for backwards compatibility

  // Payment Info
  isCashPayment?: boolean; // True if payment_provider is 'cash' or 'contant'
  officeDeposit?: OfficeDeposit | null; // Deposit asked at the office (cash only)

  // CTA
  portalLink: string;

  // Branding (from getOrganizationBranding)
  branding: EmailBranding;
}

// ============================================
// Helper Functions
// ============================================

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
};

// ============================================
// Helper Functions
// ============================================

const resolveActualTotalPaid = (
  totalPaid: number | undefined,
  depositAmount: number | undefined,
): number => {
  return typeof totalPaid === 'number' ? totalPaid : depositAmount || 0;
};

interface OutstandingBalanceParams {
  outstandingBalance: number | undefined;
  outstandingAmount: number | undefined;
  totalAmount: number;
  actualTotalPaid: number;
}

const resolveOutstandingBalance = ({
  outstandingBalance,
  outstandingAmount,
  totalAmount,
  actualTotalPaid,
}: OutstandingBalanceParams): number => {
  if (typeof outstandingBalance === 'number') {
    return outstandingBalance;
  }
  if (typeof outstandingAmount === 'number') {
    return outstandingAmount;
  }
  return totalAmount - actualTotalPaid;
};

// ============================================
// Sub-Components
// ============================================

interface BookingDetailsProps {
  bookingNumber: string;
  tripName: string;
  startDate: string;
  endDate: string;
}

const BookingDetailsSection = ({
  bookingNumber,
  tripName,
  startDate,
  endDate,
}: BookingDetailsProps) => (
  <Section style={styles.detailsBox}>
    <Row>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Boekingsnummer</Text>
        <Text style={styles.detailValue}>{bookingNumber}</Text>
      </Column>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Reis</Text>
        <Text style={styles.detailValue}>{tripName}</Text>
      </Column>
    </Row>
    <Row>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Vertrekdatum</Text>
        <Text style={styles.detailValue}>{startDate}</Text>
      </Column>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Terugkomst</Text>
        <Text style={styles.detailValue}>{endDate}</Text>
      </Column>
    </Row>
  </Section>
);

const SpecificationTableHeader = ({ showPrices }: { showPrices: boolean }) => (
  <Row style={styles.tableHeader}>
    <Column style={showPrices ? styles.colProduct : styles.colProductWide}>
      <Text style={styles.tableHeaderText}>Omschrijving</Text>
    </Column>
    <Column style={styles.colQty}>
      <Text style={styles.tableHeaderTextCenter}>Aantal</Text>
    </Column>
    {showPrices && (
      <>
        <Column style={styles.colPrice}>
          <Text style={styles.tableHeaderTextRight}>Prijs</Text>
        </Column>
        <Column style={styles.colTotal}>
          <Text style={styles.tableHeaderTextRight}>Totaal</Text>
        </Column>
      </>
    )}
  </Row>
);

const SpecificationTableRow = ({
  line,
  showPrices,
}: {
  line: BookingLine;
  showPrices: boolean;
}) => (
  <Row style={styles.tableRow}>
    <Column style={showPrices ? styles.colProduct : styles.colProductWide}>
      <Text style={styles.tableCell}>{line.description}</Text>
    </Column>
    <Column style={styles.colQty}>
      <Text style={styles.tableCellCenter}>{line.quantity}</Text>
    </Column>
    {showPrices && (
      <>
        <Column style={styles.colPrice}>
          <Text style={styles.tableCellRight}>
            {typeof line.unitPrice === 'number' ? formatCurrency(line.unitPrice) : '-'}
          </Text>
        </Column>
        <Column style={styles.colTotal}>
          <Text style={styles.tableCellRight}>
            {typeof line.total === 'number' ? formatCurrency(line.total) : '-'}
          </Text>
        </Column>
      </>
    )}
  </Row>
);

const SpecificationTotalRow = ({
  showPrices,
  totalAmount,
}: {
  showPrices: boolean;
  totalAmount: number;
}) => (
  <Row style={styles.totalRow}>
    <Column style={showPrices ? styles.colProduct : styles.colProductWide}>
      <Text style={styles.totalLabel}>Totaalbedrag</Text>
    </Column>
    <Column style={styles.colQty}></Column>
    {showPrices && (
      <>
        <Column style={styles.colPrice}></Column>
        <Column style={styles.colTotal}>
          <Text style={styles.totalValue}>{formatCurrency(totalAmount)}</Text>
        </Column>
      </>
    )}
    {!showPrices && (
      <Column style={{ width: '35%' }}>
        <Text style={styles.totalValue}>{formatCurrency(totalAmount)}</Text>
      </Column>
    )}
  </Row>
);

const SpecificationTable = ({
  lines,
  showPrices,
  totalAmount,
}: {
  lines: BookingLine[];
  showPrices: boolean;
  totalAmount: number;
}) => (
  <Section style={styles.tableSection}>
    <SpecificationTableHeader showPrices={showPrices} />
    <Hr style={styles.tableDivider} />
    {lines.map((line, index) => (
      <SpecificationTableRow key={index} line={line} showPrices={showPrices} />
    ))}
    <Hr style={styles.tableDivider} />
    <SpecificationTotalRow showPrices={showPrices} totalAmount={totalAmount} />
  </Section>
);

const OutstandingBalanceRows = ({
  actualTotalPaid,
  actualOutstandingBalance,
}: {
  actualTotalPaid: number;
  actualOutstandingBalance: number;
}) => (
  <>
    {actualTotalPaid > 0 && (
      <Row style={styles.financialRow}>
        <Column style={styles.financialLabel}>
          <Text style={styles.financialText}>Reeds voldaan</Text>
        </Column>
        <Column style={styles.financialValue}>
          <Text style={styles.financialTextRight}>{formatCurrency(actualTotalPaid)}</Text>
        </Column>
      </Row>
    )}
    <Row style={styles.financialRow}>
      <Column style={styles.financialLabel}>
        <Text style={styles.financialTextBold}>Nog te betalen</Text>
      </Column>
      <Column style={styles.financialValue}>
        <Text style={styles.financialTextBoldRight}>
          {formatCurrency(Math.max(0, actualOutstandingBalance))}
        </Text>
      </Column>
    </Row>
  </>
);

const OnlinePaymentSummary = ({
  actualTotalPaid,
  actualOutstandingBalance,
  hasOutstanding,
}: {
  actualTotalPaid: number;
  actualOutstandingBalance: number;
  hasOutstanding: boolean;
}) => {
  if (actualTotalPaid <= 0 && !hasOutstanding) {
    return null;
  }

  return (
    <Section style={styles.financialSection}>
      <OutstandingBalanceRows
        actualTotalPaid={actualTotalPaid}
        actualOutstandingBalance={actualOutstandingBalance}
      />
    </Section>
  );
};

const buildOfficeDepositText = (officeDeposit: OfficeDeposit | null | undefined): string => {
  if (!officeDeposit) {
    return 'Graag ontvangen wij binnen 3 werkdagen de aanbetaling bij ons op kantoor.';
  }
  const percentage = formatDepositPercentage(officeDeposit.percentage);
  return `Graag ontvangen wij binnen 3 werkdagen de aanbetaling van ${percentage} (${formatCurrency(officeDeposit.amount)}) bij ons op kantoor.`;
};

const OfficePaymentNotice = ({ officeDeposit }: { officeDeposit?: OfficeDeposit | null }) => (
  <Row>
    <Column>
      <Text style={styles.cashNoteHeading}>BETALEN OP KANTOOR</Text>
      <Text style={styles.cashNote}>
        {"U heeft gekozen voor het 'betalen op kantoor'. "}
        {buildOfficeDepositText(officeDeposit)} Mochten wij de aanbetaling niet ontvangen behouden
        wij het recht op de boeking te annuleren.
      </Text>
      <Text style={styles.cashNote}>
        Indien u liever een factuur wilt ontvangen voor uw aanbetaling kan dat uiteraard ook.
      </Text>
    </Column>
  </Row>
);

const CashPaymentSummary = ({
  actualTotalPaid,
  actualOutstandingBalance,
  officeDeposit,
}: {
  actualTotalPaid: number;
  actualOutstandingBalance: number;
  officeDeposit?: OfficeDeposit | null;
}) => (
  <Section style={styles.cashSection}>
    <OutstandingBalanceRows
      actualTotalPaid={actualTotalPaid}
      actualOutstandingBalance={actualOutstandingBalance}
    />
    <OfficePaymentNotice officeDeposit={officeDeposit} />
  </Section>
);

const PaidSuccessSection = ({ totalAmount }: { totalAmount: number }) => (
  <Section style={styles.paidSection}>
    <Row>
      <Column>
        <Text style={styles.paidText}>✓ Betaling van {formatCurrency(totalAmount)} ontvangen</Text>
      </Column>
    </Row>
  </Section>
);

const NextStepsSection = ({
  hasOutstanding,
  isCashPayment,
}: {
  hasOutstanding: boolean;
  isCashPayment: boolean;
}) => (
  <Section style={styles.nextStepsSection}>
    <Text style={styles.sectionTitle}>Wat nu?</Text>
    <Text style={styles.paragraph}>Vul de gegevens in van u en eventuele mede-boekers:</Text>
    <Text style={styles.listItem}>• Persoonsgegevens aanvullen</Text>
    <Text style={styles.listItem}>• Paspoorten uploaden</Text>
    <Text style={styles.listItem}>• Kamertype voor iedere pelgrim selecteren</Text>
    {hasOutstanding && !isCashPayment && <Text style={styles.listItem}>• Betalingen doen</Text>}
  </Section>
);

// ============================================
// Financial Summary Resolver
// ============================================

interface FinancialSummaryProps {
  isCashPayment: boolean;
  actualTotalPaid: number;
  actualOutstandingBalance: number;
  hasOutstanding: boolean;
  showPaidSuccess: boolean;
  totalAmount: number;
  officeDeposit?: OfficeDeposit | null;
}

const FinancialSummarySection = ({
  isCashPayment,
  actualTotalPaid,
  actualOutstandingBalance,
  hasOutstanding,
  showPaidSuccess,
  totalAmount,
  officeDeposit,
}: FinancialSummaryProps) => (
  <>
    {!isCashPayment && (
      <OnlinePaymentSummary
        actualTotalPaid={actualTotalPaid}
        actualOutstandingBalance={actualOutstandingBalance}
        hasOutstanding={hasOutstanding}
      />
    )}
    {isCashPayment && (
      <CashPaymentSummary
        actualTotalPaid={actualTotalPaid}
        actualOutstandingBalance={actualOutstandingBalance}
        officeDeposit={officeDeposit}
      />
    )}
    {showPaidSuccess && <PaidSuccessSection totalAmount={totalAmount} />}
  </>
);

// ============================================
// Payment State Resolver
// ============================================

const resolvePaymentState = (props: BookingConfirmationEmailProps) => {
  const actualTotalPaid = resolveActualTotalPaid(props.totalPaid, props.depositAmount);
  const actualOutstandingBalance = resolveOutstandingBalance({
    outstandingBalance: props.outstandingBalance,
    outstandingAmount: props.outstandingAmount,
    totalAmount: props.totalAmount,
    actualTotalPaid,
  });
  const hasOutstanding = actualOutstandingBalance > 0;
  const isCash = props.isCashPayment ?? false;

  return {
    actualTotalPaid,
    actualOutstandingBalance,
    hasOutstanding,
    showPaidSuccess: !hasOutstanding && !isCash,
  };
};

const IntroductionSection = ({
  customerName,
  tripName,
}: {
  customerName: string;
  tripName: string;
}) => (
  <>
    <Text style={styles.greeting}>Beste {customerName},</Text>
    <Text style={styles.paragraph}>
      Gefeliciteerd! Uw boeking voor <strong>{tripName}</strong> is bevestigd. Hieronder vindt u het
      complete overzicht van uw boeking.
    </Text>
  </>
);

// ============================================
// Booking Confirmation Email Component
// ============================================

export const BookingConfirmationEmail = (props: BookingConfirmationEmailProps) => {
  const { lines, totalAmount, isCashPayment = false, portalLink, branding } = props;
  const showPrices = lines.some((line) => typeof line.unitPrice === 'number' && line.unitPrice > 0);
  const payment = resolvePaymentState(props);

  return (
    <EmailLayout
      previewText={`Boeking ${props.bookingNumber} bevestigd - ${props.tripName}`}
      headerTitle="Boeking bevestigd"
      branding={branding}
      cta={{ text: 'Gegevens invullen', link: portalLink }}
    >
      <IntroductionSection customerName={props.customerName} tripName={props.tripName} />
      <BookingDetailsSection
        bookingNumber={props.bookingNumber}
        tripName={props.tripName}
        startDate={props.startDate}
        endDate={props.endDate}
      />
      <Text style={styles.sectionTitle}>Boekingsoverzicht</Text>
      <SpecificationTable lines={lines} showPrices={showPrices} totalAmount={totalAmount} />
      <FinancialSummarySection
        isCashPayment={isCashPayment}
        actualTotalPaid={payment.actualTotalPaid}
        actualOutstandingBalance={payment.actualOutstandingBalance}
        hasOutstanding={payment.hasOutstanding}
        showPaidSuccess={payment.showPaidSuccess}
        totalAmount={totalAmount}
        officeDeposit={props.officeDeposit}
      />
      <NextStepsSection hasOutstanding={payment.hasOutstanding} isCashPayment={isCashPayment} />
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const styles = {
  greeting: {
    color: '#1F2937',
    fontSize: '16px',
    lineHeight: '26px',
    margin: '0 0 16px 0',
  },

  paragraph: {
    color: '#4B5563',
    fontSize: '16px',
    lineHeight: '26px',
    margin: '0 0 24px 0',
  },

  sectionTitle: {
    color: '#1F2937',
    fontSize: '18px',
    fontWeight: '700' as const,
    margin: '0 0 16px 0',
  },

  detailsBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: '8px',
    padding: '20px',
    marginBottom: '32px',
  },

  detailColumn: {
    paddingRight: '16px',
    paddingBottom: '12px',
  },

  detailLabel: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0 0 4px 0',
  },

  detailValue: {
    color: '#1F2937',
    fontSize: '16px',
    fontWeight: '600' as const,
    margin: '0',
  },

  tableSection: {
    marginBottom: '24px',
  },

  tableHeader: {
    backgroundColor: '#F3F4F6',
  },

  tableHeaderText: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0',
    padding: '12px 8px',
  },

  tableHeaderTextCenter: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'center' as const,
  },

  tableHeaderTextRight: {
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'right' as const,
  },

  tableDivider: {
    borderColor: '#E5E7EB',
    margin: '0',
  },

  tableRow: {
    borderBottom: '1px solid #F3F4F6',
  },

  tableCell: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
    padding: '12px 8px',
  },

  tableCellCenter: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'center' as const,
  },

  tableCellRight: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
    padding: '12px 8px',
    textAlign: 'right' as const,
  },

  totalRow: {
    backgroundColor: '#F9FAFB',
  },

  totalLabel: {
    color: '#1F2937',
    fontSize: '16px',
    fontWeight: '700' as const,
    margin: '0',
    padding: '16px 8px',
  },

  totalValue: {
    color: '#1F2937',
    fontSize: '18px',
    fontWeight: '700' as const,
    margin: '0',
    padding: '16px 8px',
    textAlign: 'right' as const,
  },

  // Column widths (with prices)
  colProduct: {
    width: '50%',
  },

  colProductWide: {
    width: '65%',
  },

  colQty: {
    width: '15%',
  },

  colPrice: {
    width: '17.5%',
  },

  colTotal: {
    width: '17.5%',
  },

  // Financial section
  financialSection: {
    backgroundColor: '#EFF6FF',
    borderRadius: '8px',
    padding: '16px 20px',
    marginBottom: '32px',
  },

  financialRow: {
    marginBottom: '8px',
  },

  financialLabel: {
    width: '60%',
  },

  financialValue: {
    width: '40%',
  },

  financialText: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
  },

  financialTextRight: {
    color: '#1F2937',
    fontSize: '14px',
    margin: '0',
    textAlign: 'right' as const,
  },

  financialTextBold: {
    color: '#1F2937',
    fontSize: '14px',
    fontWeight: '700' as const,
    margin: '0',
  },

  financialTextBoldRight: {
    color: '#1F2937',
    fontSize: '14px',
    fontWeight: '700' as const,
    margin: '0',
    textAlign: 'right' as const,
  },

  // Paid section (for full online payments)
  paidSection: {
    backgroundColor: '#ECFDF5',
    borderRadius: '8px',
    padding: '16px 20px',
    marginBottom: '32px',
  },

  paidText: {
    color: '#047857',
    fontSize: '16px',
    fontWeight: '600' as const,
    margin: '0',
    textAlign: 'center' as const,
  },

  // Cash payment section (nothing paid yet)
  cashSection: {
    backgroundColor: '#FEF3C7',
    borderRadius: '8px',
    padding: '16px 20px',
    marginBottom: '32px',
  },

  cashNoteHeading: {
    color: '#92400E',
    fontSize: '13px',
    fontWeight: '700' as const,
    margin: '12px 0 0 0',
    textAlign: 'center' as const,
  },

  cashNote: {
    color: '#92400E',
    fontSize: '13px',
    fontStyle: 'italic' as const,
    margin: '12px 0 0 0',
    textAlign: 'center' as const,
  },

  // Next steps section
  nextStepsSection: {
    marginBottom: '24px',
  },

  listItem: {
    color: '#4B5563',
    fontSize: '14px',
    lineHeight: '24px',
    margin: '0 0 4px 0',
  },

  footerNote: {
    color: '#6B7280',
    fontSize: '14px',
    lineHeight: '22px',
    margin: '0 0 12px 0',
  },

  link: {
    color: '#2563EB',
    textDecoration: 'underline',
  },
};

// ============================================
// Exports
// ============================================

export default BookingConfirmationEmail;
export type { BookingConfirmationEmailProps, BookingLine };
