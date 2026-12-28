import * as React from 'react';

import { Button, Column, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { joinedNames } from '@/lib/email/localized-facts';
import { formatCurrency } from '@/lib/i18n/format';

import { directionAttributes, isolated, ltr, richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

import type { AmendmentDiff } from '@/lib/services/booking/amendment/amendment-snapshot-diff';

// ============================================
// Types
// ============================================

export type AmendmentMoneyBlock =
  | { kind: 'pay'; paid: number | null; open: number; paymentUrl: string | null }
  /** `online`: the part refunded through the payment provider (#650). */
  | { kind: 'refund'; amount: number; online: number }
  | { kind: 'credit'; amount: number };

export interface AmendmentCompletionBlock {
  // Empty: the mail says "the new travellers" in the language of the recipient.
  names: string[];
  url: string;
}

export interface BookingAmendmentEmailProps {
  customerName: string;
  bookingNumber: string;
  // Card #703: the rows are written by diffAmendmentSnapshots in the same language.
  diff: AmendmentDiff;
  money: AmendmentMoneyBlock | null;
  completion: AmendmentCompletionBlock | null;
  branding: EmailBranding;
  language?: EmailLanguage;
}

/** The subject line of the amendment. */
export function bookingAmendmentSubject(bookingNumber: string, language: EmailLanguage): string {
  return language.translate('bookingAmendment.subject', { bookingNumber });
}

interface LanguageProps {
  language: EmailLanguage;
}

// ============================================
// Sub-components
// ============================================

const TripChangeBlock = ({
  tripChange,
  language,
}: {
  tripChange: NonNullable<AmendmentDiff['tripChange']>;
} & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.tripBox} {...directionAttributes(language)}>
      <Text style={styles.tripText}>
        {language.translate.rich('bookingAmendment.tripChanged', {
          from: tripChange.from,
          to: tripChange.to,
          ...richTagsFor(language),
        })}
      </Text>
    </Section>
  );
};

// #650: every row is its own table in e-mail HTML, so fixed column widths keep the
// columns aligned; the before/after values are centred.
const LABEL_COLUMN = { width: '50%' };
const VALUE_COLUMN = { width: '25%', textAlign: 'center' as const };

const DiffTable = ({ diff, language }: { diff: AmendmentDiff } & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate, locale } = language;
  return (
    <Section style={styles.table} {...directionAttributes(language)}>
      <Row {...directionAttributes(language)}>
        <Column style={{ ...styles.headCell, ...LABEL_COLUMN }}>
          {translate('bookingAmendment.columnPart')}
        </Column>
        <Column style={{ ...styles.headCell, ...VALUE_COLUMN }}>
          {translate('bookingAmendment.columnWas')}
        </Column>
        <Column style={{ ...styles.headCell, ...VALUE_COLUMN }}>
          {translate('bookingAmendment.columnNow')}
        </Column>
      </Row>
      {diff.rows.map((row, index) => (
        <Row key={`${row.category}-${index}`} {...directionAttributes(language)}>
          <Column style={{ ...styles.cell, ...LABEL_COLUMN }}>
            {isolated(language, row.label)}
          </Column>
          <Column style={{ ...styles.cell, ...VALUE_COLUMN }}>{isolated(language, row.was)}</Column>
          <Column style={{ ...styles.cell, ...VALUE_COLUMN }}>{isolated(language, row.now)}</Column>
        </Row>
      ))}
      <Row {...directionAttributes(language)}>
        <Column style={{ ...styles.totalCell, ...LABEL_COLUMN }}>
          {translate('bookingAmendment.totalAmount')}
        </Column>
        <Column style={{ ...styles.totalCell, ...VALUE_COLUMN }}>
          {ltr(language, formatCurrency(diff.total.from, locale))}
        </Column>
        <Column style={{ ...styles.totalCell, ...VALUE_COLUMN }}>
          {ltr(language, formatCurrency(diff.total.to, locale))}
        </Column>
      </Row>
    </Section>
  );
};

const ActionButton = ({ href, text, color }: { href: string; text: string; color: string }) => (
  <Section style={baseStyles.buttonSection}>
    <Button href={href} style={{ ...baseStyles.button, backgroundColor: color }}>
      {text}
    </Button>
  </Section>
);

const PayBlock = ({
  money,
  buttonColor,
  language,
}: {
  money: Extract<AmendmentMoneyBlock, { kind: 'pay' }>;
  buttonColor: string;
} & LanguageProps) => {
  const { translate, locale } = language;
  const tags = richTagsFor(language);
  return (
    <Section
      style={directedStyles(baseStyles, language).moneyBox}
      {...directionAttributes(language)}
    >
      <Text style={baseStyles.moneyText}>
        {money.paid !== null && (
          <>
            {translate.rich('bookingAmendment.moneyPaid', {
              amount: formatCurrency(money.paid, locale),
              ...tags,
            })}{' '}
          </>
        )}
        {translate.rich('bookingAmendment.moneyOpen', {
          amount: formatCurrency(money.open, locale),
          ...tags,
        })}
      </Text>
      {money.paymentUrl && (
        <ActionButton
          href={money.paymentUrl}
          text={translate('bookingAmendment.payNow')}
          color={buttonColor}
        />
      )}
    </Section>
  );
};

/** #650: the payment-provider sentence; only an online refund goes through the provider. */
function providerSentence(
  money: { amount: number; online: number },
  language: LanguageProps['language'],
) {
  if (money.online <= 0) {
    return null;
  }
  const tags = richTagsFor(language);
  return money.online >= money.amount
    ? language.translate.rich('bookingAmendment.moneyRefundOnline', tags)
    : language.translate.rich('bookingAmendment.moneyRefundOnlinePart', {
        amount: formatCurrency(money.online, language.locale),
        ...tags,
      });
}

function moneySentence(money: AmendmentMoneyBlock, language: LanguageProps['language']) {
  const key = money.kind === 'refund' ? 'moneyRefund' : 'moneyCredit';
  return language.translate.rich(`bookingAmendment.${key}`, {
    amount: formatCurrency(money.kind === 'pay' ? 0 : money.amount, language.locale),
    ...richTagsFor(language),
  });
}

const MoneySection = ({
  money,
  buttonColor,
  language,
}: {
  money: AmendmentMoneyBlock;
  buttonColor: string;
} & LanguageProps) => {
  if (money.kind === 'pay') {
    return <PayBlock money={money} buttonColor={buttonColor} language={language} />;
  }
  const provider = money.kind === 'refund' ? providerSentence(money, language) : null;
  return (
    <Section
      style={directedStyles(baseStyles, language).moneyBox}
      {...directionAttributes(language)}
    >
      <Text style={baseStyles.moneyText}>
        <strong>{moneySentence(money, language)}</strong>
        {provider && <> {provider}</>}
      </Text>
    </Section>
  );
};

const CompletionSection = ({
  completion,
  buttonColor,
  language,
}: {
  completion: AmendmentCompletionBlock;
  buttonColor: string;
} & LanguageProps) => {
  const { translate } = language;
  const names =
    completion.names.length > 0
      ? joinedNames(language, completion.names)
      : translate('bookingAmendment.newTravellers');
  return (
    <Section
      style={directedStyles(baseStyles, language).completionBox}
      {...directionAttributes(language)}
    >
      <Text style={baseStyles.completionText}>
        {translate.rich('bookingAmendment.completion', { names, ...richTagsFor(language) })}
      </Text>
      <ActionButton
        href={completion.url}
        text={translate('bookingAmendment.fillInDetails')}
        color={buttonColor}
      />
    </Section>
  );
};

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
  language = DUTCH_EMAIL_LANGUAGE,
}: BookingAmendmentEmailProps) => {
  const buttonColor = branding.buttonColor || '#2563EB';
  const { translate } = language;
  return (
    <EmailLayout
      previewText={bookingAmendmentSubject(bookingNumber, language)}
      headerTitle={translate('bookingAmendment.headerTitle')}
      branding={branding}
      language={language}
    >
      {diff.tripChange && <TripChangeBlock tripChange={diff.tripChange} language={language} />}
      <Text style={baseStyles.paragraph}>
        {translate('common.greeting', { name: customerName })}
      </Text>
      <Text style={baseStyles.paragraph}>
        {translate.rich('bookingAmendment.intro', { bookingNumber, ...richTagsFor(language) })}
      </Text>
      <DiffTable diff={diff} language={language} />
      {money && <MoneySection money={money} buttonColor={buttonColor} language={language} />}
      {completion && (
        <CompletionSection completion={completion} buttonColor={buttonColor} language={language} />
      )}
    </EmailLayout>
  );
};

// ============================================
// Styles
// ============================================

const baseStyles = {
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
