import * as React from 'react';

import { Column, Hr, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCurrency } from '@/lib/i18n/format';
import { formatDepositPercentage, type OfficeDeposit } from '@/lib/utils/office-payment-deposit';

import { directionAttributes, isolated, ltr, richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

// Card #703: `description` is the Dutch text the caller has always written
// (room and person-type labels typed by the organisation stay as typed). The
// fixed words a caller adds itself carry a `kind`, so another language writes
// them itself: a discount line (reference = the code), the fallback line of
// the travellers (reference = the trip name) and an extra without a name.
type BookingLineKind = 'discount' | 'travellers' | 'unnamedExtra';

interface BookingLine {
  description: string;
  quantity: number;
  unitPrice?: number;
  total?: number;
  kind?: BookingLineKind;
  reference?: string;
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

  // Card #703: the recipient's language. The sender passes startDate and endDate
  // already written in it. Default: Dutch.
  language?: EmailLanguage;
}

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

function describeLine(line: BookingLine, language: EmailLanguage): string {
  const { translate } = language;
  switch (line.kind) {
    case 'discount':
      return line.reference
        ? translate('bookingConfirmation.lineDiscountWithCode', { code: line.reference })
        : translate('bookingConfirmation.lineDiscount');
    case 'travellers':
      return translate('bookingConfirmation.lineTravellers', {
        tripName: line.reference ?? translate('common.fallbackTripName'),
      });
    case 'unnamedExtra':
      return translate('bookingConfirmation.lineExtra');
    default:
      return line.description;
  }
}

/** The subject line of the confirmation; the legacy mail has no booking number in it. */
export function bookingConfirmationSubject(
  tripName: string,
  bookingNumber: string | null,
  language: EmailLanguage,
): string {
  return bookingNumber === null
    ? language.translate('bookingConfirmation.subjectLegacy', { tripName })
    : language.translate('bookingConfirmation.subject', { tripName, bookingNumber });
}

// ============================================
// Sub-Components
// ============================================

interface BookingDetailsProps {
  bookingNumber: string;
  tripName: string;
  startDate: string;
  endDate: string;
  language: EmailLanguage;
}

const BookingDetailsSection = ({
  bookingNumber,
  tripName,
  startDate,
  endDate,
  language,
}: BookingDetailsProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  return (
    <Section style={styles.detailsBox} {...directionAttributes(language)}>
      <Row {...directionAttributes(language)}>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{translate('bookingConfirmation.bookingNumber')}</Text>
          <Text style={styles.detailValue}>{ltr(language, bookingNumber)}</Text>
        </Column>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{translate('bookingConfirmation.trip')}</Text>
          <Text style={styles.detailValue}>{isolated(language, tripName)}</Text>
        </Column>
      </Row>
      <Row {...directionAttributes(language)}>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{translate('bookingConfirmation.departureDate')}</Text>
          <Text style={styles.detailValue}>{isolated(language, startDate)}</Text>
        </Column>
        <Column style={styles.detailColumn}>
          <Text style={styles.detailLabel}>{translate('bookingConfirmation.returnDate')}</Text>
          <Text style={styles.detailValue}>{isolated(language, endDate)}</Text>
        </Column>
      </Row>
    </Section>
  );
};

const SpecificationTableHeader = ({
  showPrices,
  language,
}: {
  showPrices: boolean;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  const { translate } = language;
  return (
    <Row style={styles.tableHeader} {...directionAttributes(language)}>
      <Column style={showPrices ? styles.colProduct : styles.colProductWide}>
        <Text style={styles.tableHeaderText}>
          {translate('bookingConfirmation.colDescription')}
        </Text>
      </Column>
      <Column style={styles.colQty}>
        <Text style={styles.tableHeaderTextCenter}>
          {translate('bookingConfirmation.colQuantity')}
        </Text>
      </Column>
      {showPrices && (
        <>
          <Column style={styles.colPrice}>
            <Text style={styles.tableHeaderTextRight}>
              {translate('bookingConfirmation.colPrice')}
            </Text>
          </Column>
          <Column style={styles.colTotal}>
            <Text style={styles.tableHeaderTextRight}>
              {translate('bookingConfirmation.colTotal')}
            </Text>
          </Column>
        </>
      )}
    </Row>
  );
};

const SpecificationTableRow = ({
  line,
  showPrices,
  language,
}: {
  line: BookingLine;
  showPrices: boolean;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  const money = (amount: number | undefined) =>
    typeof amount === 'number' ? ltr(language, formatCurrency(amount, language.locale)) : '-';
  return (
    <Row style={styles.tableRow} {...directionAttributes(language)}>
      <Column style={showPrices ? styles.colProduct : styles.colProductWide}>
        <Text style={styles.tableCell}>{describeLine(line, language)}</Text>
      </Column>
      <Column style={styles.colQty}>
        <Text style={styles.tableCellCenter}>{line.quantity}</Text>
      </Column>
      {showPrices && (
        <>
          <Column style={styles.colPrice}>
            <Text style={styles.tableCellRight}>{money(line.unitPrice)}</Text>
          </Column>
          <Column style={styles.colTotal}>
            <Text style={styles.tableCellRight}>{money(line.total)}</Text>
          </Column>
        </>
      )}
    </Row>
  );
};

const SpecificationTotalRow = ({
  showPrices,
  totalAmount,
  language,
}: {
  showPrices: boolean;
  totalAmount: number;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  const total = ltr(language, formatCurrency(totalAmount, language.locale));
  return (
    <Row style={styles.totalRow} {...directionAttributes(language)}>
      <Column style={showPrices ? styles.colProduct : styles.colProductWide}>
        <Text style={styles.totalLabel}>
          {language.translate('bookingConfirmation.totalAmount')}
        </Text>
      </Column>
      <Column style={styles.colQty}></Column>
      {showPrices && (
        <>
          <Column style={styles.colPrice}></Column>
          <Column style={styles.colTotal}>
            <Text style={styles.totalValue}>{total}</Text>
          </Column>
        </>
      )}
      {!showPrices && (
        <Column style={{ width: '35%' }}>
          <Text style={styles.totalValue}>{total}</Text>
        </Column>
      )}
    </Row>
  );
};

const SpecificationTable = ({
  lines,
  showPrices,
  totalAmount,
  language,
}: {
  lines: BookingLine[];
  showPrices: boolean;
  totalAmount: number;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.tableSection} {...directionAttributes(language)}>
      <SpecificationTableHeader showPrices={showPrices} language={language} />
      <Hr style={styles.tableDivider} />
      {lines.map((line, index) => (
        <SpecificationTableRow
          key={index}
          line={line}
          showPrices={showPrices}
          language={language}
        />
      ))}
      <Hr style={styles.tableDivider} />
      <SpecificationTotalRow
        showPrices={showPrices}
        totalAmount={totalAmount}
        language={language}
      />
    </Section>
  );
};

const OutstandingBalanceRows = ({
  actualTotalPaid,
  actualOutstandingBalance,
  language,
}: {
  actualTotalPaid: number;
  actualOutstandingBalance: number;
  language: EmailLanguage;
}) => {
  const styles = directedStyles(baseStyles, language);
  const { translate, locale } = language;
  return (
    <>
      {actualTotalPaid > 0 && (
        <Row style={styles.financialRow} {...directionAttributes(language)}>
          <Column style={styles.financialLabel}>
            <Text style={styles.financialText}>{translate('bookingConfirmation.alreadyPaid')}</Text>
          </Column>
          <Column style={styles.financialValue}>
            <Text style={styles.financialTextRight}>
              {ltr(language, formatCurrency(actualTotalPaid, locale))}
            </Text>
          </Column>
        </Row>
      )}
      <Row style={styles.financialRow} {...directionAttributes(language)}>
        <Column style={styles.financialLabel}>
          <Text style={styles.financialTextBold}>
            {translate('bookingConfirmation.stillToPay')}
          </Text>
        </Column>
        <Column style={styles.financialValue}>
          <Text style={styles.financialTextBoldRight}>
            {ltr(language, formatCurrency(Math.max(0, actualOutstandingBalance), locale))}
          </Text>
        </Column>
      </Row>
    </>
  );
};

const OnlinePaymentSummary = ({
  actualTotalPaid,
  actualOutstandingBalance,
  hasOutstanding,
  language,
}: {
  actualTotalPaid: number;
  actualOutstandingBalance: number;
  hasOutstanding: boolean;
  language: EmailLanguage;
}) => {
  if (actualTotalPaid <= 0 && !hasOutstanding) {
    return null;
  }

  return (
    <Section style={baseStyles.financialSection} {...directionAttributes(language)}>
      <OutstandingBalanceRows
        actualTotalPaid={actualTotalPaid}
        actualOutstandingBalance={actualOutstandingBalance}
        language={language}
      />
    </Section>
  );
};

const OfficePaymentNotice = ({
  officeDeposit,
  language,
}: {
  officeDeposit?: OfficeDeposit | null;
  language: EmailLanguage;
}) => {
  const { translate, locale } = language;
  return (
    <Row>
      <Column>
        <Text style={baseStyles.cashNoteHeading}>
          {translate('bookingConfirmation.officeTitle')}
        </Text>
        <Text style={baseStyles.cashNote}>
          {translate.rich('bookingConfirmation.officeNotice', {
            withDeposit: officeDeposit ? 'yes' : 'no',
            percentage: officeDeposit
              ? formatDepositPercentage(officeDeposit.percentage, locale)
              : '',
            amount: officeDeposit ? formatCurrency(officeDeposit.amount, locale) : '',
            ...richTagsFor(language),
          })}
        </Text>
        <Text style={baseStyles.cashNote}>{translate('bookingConfirmation.officeInvoice')}</Text>
      </Column>
    </Row>
  );
};

const CashPaymentSummary = ({
  actualTotalPaid,
  actualOutstandingBalance,
  officeDeposit,
  language,
}: {
  actualTotalPaid: number;
  actualOutstandingBalance: number;
  officeDeposit?: OfficeDeposit | null;
  language: EmailLanguage;
}) => (
  <Section style={baseStyles.cashSection} {...directionAttributes(language)}>
    <OutstandingBalanceRows
      actualTotalPaid={actualTotalPaid}
      actualOutstandingBalance={actualOutstandingBalance}
      language={language}
    />
    <OfficePaymentNotice officeDeposit={officeDeposit} language={language} />
  </Section>
);

const PaidSuccessSection = ({
  totalAmount,
  language,
}: {
  totalAmount: number;
  language: EmailLanguage;
}) => (
  <Section style={baseStyles.paidSection} {...directionAttributes(language)}>
    <Row>
      <Column>
        <Text style={baseStyles.paidText}>
          {language.translate.rich('bookingConfirmation.paidInFull', {
            amount: formatCurrency(totalAmount, language.locale),
            ...richTagsFor(language),
          })}
        </Text>
      </Column>
    </Row>
  </Section>
);

const NextStepsSection = ({
  hasOutstanding,
  isCashPayment,
  language,
}: {
  hasOutstanding: boolean;
  isCashPayment: boolean;
  language: EmailLanguage;
}) => {
  const { translate } = language;
  return (
    <Section style={baseStyles.nextStepsSection} {...directionAttributes(language)}>
      <Text style={baseStyles.sectionTitle}>{translate('bookingConfirmation.nextTitle')}</Text>
      <Text style={baseStyles.paragraph}>{translate('bookingConfirmation.nextIntro')}</Text>
      <Text style={baseStyles.listItem}>{translate('bookingConfirmation.nextPersonal')}</Text>
      <Text style={baseStyles.listItem}>{translate('bookingConfirmation.nextPassports')}</Text>
      <Text style={baseStyles.listItem}>{translate('bookingConfirmation.nextRooms')}</Text>
      {hasOutstanding && !isCashPayment && (
        <Text style={baseStyles.listItem}>{translate('bookingConfirmation.nextPayments')}</Text>
      )}
    </Section>
  );
};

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
  language: EmailLanguage;
}

const FinancialSummarySection = ({
  isCashPayment,
  actualTotalPaid,
  actualOutstandingBalance,
  hasOutstanding,
  showPaidSuccess,
  totalAmount,
  officeDeposit,
  language,
}: FinancialSummaryProps) => (
  <>
    {!isCashPayment && (
      <OnlinePaymentSummary
        actualTotalPaid={actualTotalPaid}
        actualOutstandingBalance={actualOutstandingBalance}
        hasOutstanding={hasOutstanding}
        language={language}
      />
    )}
    {isCashPayment && (
      <CashPaymentSummary
        actualTotalPaid={actualTotalPaid}
        actualOutstandingBalance={actualOutstandingBalance}
        officeDeposit={officeDeposit}
        language={language}
      />
    )}
    {showPaidSuccess && <PaidSuccessSection totalAmount={totalAmount} language={language} />}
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
  language,
}: {
  customerName: string;
  tripName: string;
  language: EmailLanguage;
}) => (
  <>
    <Text style={baseStyles.greeting}>
      {language.translate('common.greeting', { name: customerName })}
    </Text>
    <Text style={baseStyles.paragraph}>
      {language.translate.rich('bookingConfirmation.intro', {
        tripName,
        ...richTagsFor(language),
      })}
    </Text>
  </>
);

// ============================================
// Booking Confirmation Email Component
// ============================================

const ConfirmationDetails = ({
  props,
  language,
}: {
  props: BookingConfirmationEmailProps;
  language: EmailLanguage;
}) => (
  <>
    <IntroductionSection
      customerName={props.customerName}
      tripName={props.tripName}
      language={language}
    />
    <BookingDetailsSection
      bookingNumber={props.bookingNumber}
      tripName={props.tripName}
      startDate={props.startDate}
      endDate={props.endDate}
      language={language}
    />
  </>
);

const ConfirmationContent = ({
  props,
  language,
}: {
  props: BookingConfirmationEmailProps;
  language: EmailLanguage;
}) => {
  const { lines, totalAmount, isCashPayment = false } = props;
  const showPrices = lines.some((line) => typeof line.unitPrice === 'number' && line.unitPrice > 0);
  const payment = resolvePaymentState(props);

  return (
    <>
      <ConfirmationDetails props={props} language={language} />
      <Text style={baseStyles.sectionTitle}>
        {language.translate('bookingConfirmation.overviewTitle')}
      </Text>
      <SpecificationTable
        lines={lines}
        showPrices={showPrices}
        totalAmount={totalAmount}
        language={language}
      />
      <FinancialSummarySection
        isCashPayment={isCashPayment}
        actualTotalPaid={payment.actualTotalPaid}
        actualOutstandingBalance={payment.actualOutstandingBalance}
        hasOutstanding={payment.hasOutstanding}
        showPaidSuccess={payment.showPaidSuccess}
        totalAmount={totalAmount}
        officeDeposit={props.officeDeposit}
        language={language}
      />
      <NextStepsSection
        hasOutstanding={payment.hasOutstanding}
        isCashPayment={isCashPayment}
        language={language}
      />
    </>
  );
};

export const BookingConfirmationEmail = (props: BookingConfirmationEmailProps) => {
  const { portalLink, branding, language = DUTCH_EMAIL_LANGUAGE } = props;
  const { translate } = language;

  return (
    <EmailLayout
      previewText={translate('bookingConfirmation.preview', {
        bookingNumber: props.bookingNumber,
        tripName: props.tripName,
      })}
      headerTitle={translate('bookingConfirmation.headerTitle')}
      branding={branding}
      language={language}
      cta={{ text: translate('bookingConfirmation.fillInDetails'), link: portalLink }}
    >
      <ConfirmationContent props={props} language={language} />
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const baseStyles = {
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
