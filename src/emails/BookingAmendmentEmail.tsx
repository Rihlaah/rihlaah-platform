import * as React from 'react';

import { Button, Column, Row, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

import type { AmendmentDiff } from '@/lib/services/booking/amendment/amendment-snapshot-diff';

// ============================================
// Types
// ============================================

export type AmendmentMoneyBlock =
  | { kind: 'pay'; paid: number | null; open: number; paymentUrl: string | null }
  | { kind: 'refund'; amount: number }
  | { kind: 'credit'; amount: number };

export interface AmendmentCompletionBlock {
  names: string[];
  url: string;
}

export interface BookingAmendmentEmailProps {
  customerName: string;
  bookingNumber: string;
  diff: AmendmentDiff;
  money: AmendmentMoneyBlock | null;
  completion: AmendmentCompletionBlock | null;
  branding: EmailBranding;
}

const formatCurrency = (amount: number): string =>
  new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);

// ============================================
// Sub-components
// ============================================

const TripChangeBlock = ({
  tripChange,
}: {
  tripChange: NonNullable<AmendmentDiff['tripChange']>;
}) => (
  <Section style={styles.tripBox}>
    <Text style={styles.tripText}>
      <strong>Je reis is gewijzigd:</strong> {tripChange.from} → {tripChange.to}
    </Text>
  </Section>
);

const DiffTable = ({ diff }: { diff: AmendmentDiff }) => (
  <Section style={styles.table}>
    <Row>
      <Column style={styles.headCell}>Onderdeel</Column>
      <Column style={styles.headCell}>Was</Column>
      <Column style={styles.headCell}>Is nu</Column>
    </Row>
    {diff.rows.map((row, index) => (
      <Row key={`${row.category}-${index}`}>
        <Column style={styles.cell}>{row.label}</Column>
        <Column style={styles.cell}>{row.was}</Column>
        <Column style={styles.cell}>{row.now}</Column>
      </Row>
    ))}
    <Row>
      <Column style={styles.totalCell}>Totaalbedrag</Column>
      <Column style={styles.totalCell}>{formatCurrency(diff.total.from)}</Column>
      <Column style={styles.totalCell}>{formatCurrency(diff.total.to)}</Column>
    </Row>
  </Section>
);

const ActionButton = ({ href, text, color }: { href: string; text: string; color: string }) => (
  <Section style={styles.buttonSection}>
    <Button href={href} style={{ ...styles.button, backgroundColor: color }}>
      {text}
    </Button>
  </Section>
);

const PayBlock = ({
  money,
  buttonColor,
}: {
  money: Extract<AmendmentMoneyBlock, { kind: 'pay' }>;
  buttonColor: string;
}) => (
  <Section style={styles.moneyBox}>
    <Text style={styles.moneyText}>
      {money.paid !== null && (
        <>
          Al betaald: <strong>{formatCurrency(money.paid)}</strong>.{' '}
        </>
      )}
      Nog te betalen: <strong>{formatCurrency(money.open)}</strong>
    </Text>
    {money.paymentUrl && (
      <ActionButton href={money.paymentUrl} text="Nu betalen" color={buttonColor} />
    )}
  </Section>
);

const MoneySection = ({
  money,
  buttonColor,
}: {
  money: AmendmentMoneyBlock;
  buttonColor: string;
}) => {
  if (money.kind === 'pay') {
    return <PayBlock money={money} buttonColor={buttonColor} />;
  }
  const sentence =
    money.kind === 'refund'
      ? `Je krijgt ${formatCurrency(money.amount)} terug`
      : `Je hebt een tegoed van ${formatCurrency(money.amount)}`;
  return (
    <Section style={styles.moneyBox}>
      <Text style={styles.moneyText}>
        <strong>{sentence}</strong>
      </Text>
    </Section>
  );
};

const CompletionSection = ({
  completion,
  buttonColor,
}: {
  completion: AmendmentCompletionBlock;
  buttonColor: string;
}) => (
  <Section style={styles.completionBox}>
    <Text style={styles.completionText}>
      <strong>Let op:</strong> van {completion.names.join(', ')} hebben we nog gegevens nodig (o.a.
      kopie paspoort en pasfoto).
    </Text>
    <ActionButton href={completion.url} text="Gegevens invullen" color={buttonColor} />
  </Section>
);

// ============================================
// Booking Amendment Email Component
// ============================================

export const BookingAmendmentEmail = ({
  customerName,
  bookingNumber,
  diff,
  money,
  completion,
  branding,
}: BookingAmendmentEmailProps) => {
  const buttonColor = branding.buttonColor || '#2563EB';
  return (
    <EmailLayout
      previewText={`Je boeking ${bookingNumber} is gewijzigd`}
      headerTitle="Boeking gewijzigd"
      branding={branding}
    >
      {diff.tripChange && <TripChangeBlock tripChange={diff.tripChange} />}
      <Text style={styles.paragraph}>Beste {customerName},</Text>
      <Text style={styles.paragraph}>
        Je boeking <strong>{bookingNumber}</strong> is gewijzigd. Hieronder zie je wat er veranderd
        is. De nieuwe factuur en, indien van toepassing, de creditnota vind je in de bijlagen.
      </Text>
      <DiffTable diff={diff} />
      {money && <MoneySection money={money} buttonColor={buttonColor} />}
      {completion && <CompletionSection completion={completion} buttonColor={buttonColor} />}
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const styles = {
  paragraph: { color: '#4B5563', fontSize: '16px', lineHeight: '26px', margin: '0 0 16px 0' },
  tripBox: {
    backgroundColor: '#FEF3C7',
    borderLeft: '4px solid #F59E0B',
    padding: '12px 16px',
    margin: '0 0 20px 0',
  },
  tripText: { color: '#92400E', fontSize: '16px', lineHeight: '24px', margin: '0' },
  table: { margin: '0 0 20px 0', width: '100%' },
  headCell: {
    borderBottom: '2px solid #E5E7EB',
    color: '#6B7280',
    fontSize: '12px',
    fontWeight: '600' as const,
    padding: '8px 4px',
    textTransform: 'uppercase' as const,
  },
  cell: {
    borderBottom: '1px solid #E5E7EB',
    color: '#1F2937',
    fontSize: '14px',
    padding: '8px 4px',
  },
  totalCell: {
    color: '#1F2937',
    fontSize: '15px',
    fontWeight: '700' as const,
    padding: '10px 4px',
  },
  moneyBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: '8px',
    padding: '16px',
    margin: '0 0 20px 0',
  },
  moneyText: { color: '#1F2937', fontSize: '16px', lineHeight: '26px', margin: '0' },
  completionBox: {
    backgroundColor: '#FEE2E2',
    borderLeft: '4px solid #DC2626',
    padding: '12px 16px',
    margin: '0 0 20px 0',
  },
  completionText: { color: '#7F1D1D', fontSize: '15px', lineHeight: '24px', margin: '0 0 8px 0' },
  buttonSection: { padding: '12px 0 0 0', textAlign: 'center' as const },
  button: {
    borderRadius: '8px',
    color: '#FFFFFF',
    display: 'inline-block',
    fontSize: '16px',
    fontWeight: '600' as const,
    padding: '12px 28px',
    textDecoration: 'none',
  },
};
