import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCurrency } from '@/lib/i18n/format';

import { richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// ============================================
// Types
// ============================================

interface RefundDetails {
  total: number;
  stripe: number;
  cash: number;
  pending?: boolean;
}

interface BookingCancellationEmailProps {
  customerName: string;
  bookingNumber: string;
  refundDetails: RefundDetails;
  branding: EmailBranding;
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

/** The subject line of the cancellation. */
export function bookingCancellationSubject(bookingNumber: string, language: EmailLanguage): string {
  return language.translate('bookingCancellation.subject', { bookingNumber });
}

// ============================================
// Sub-Components
// ============================================

interface LanguageProps {
  language: EmailLanguage;
}

const NoRefundMessage = ({ language }: LanguageProps) => (
  <Text style={directedStyles(baseStyles, language).paragraph}>
    {language.translate('bookingCancellation.noRefund')}
  </Text>
);

const PendingOnlineRefundSentence = ({ amount, language }: { amount: number } & LanguageProps) =>
  language.translate.rich('bookingCancellation.onlinePending', {
    amount: formatCurrency(amount, language.locale),
    ...richTagsFor(language),
  });

const OnlineOnlyRefundMessage = ({
  amount,
  pending,
  language,
}: { amount: number; pending: boolean } & LanguageProps) => (
  <Text style={directedStyles(baseStyles, language).paragraph}>
    {pending ? (
      <PendingOnlineRefundSentence amount={amount} language={language} />
    ) : (
      language.translate.rich('bookingCancellation.onlineDone', {
        amount: formatCurrency(amount, language.locale),
        ...richTagsFor(language),
      })
    )}
  </Text>
);

const CashOnlyRefundMessage = ({ amount, language }: { amount: number } & LanguageProps) => (
  <Text style={directedStyles(baseStyles, language).paragraph}>
    {language.translate.rich('bookingCancellation.cashOnly', {
      amount: formatCurrency(amount, language.locale),
      ...richTagsFor(language),
    })}
  </Text>
);

const MixedRefundMessage = ({
  total,
  stripe,
  cash,
  pending,
  language,
}: RefundDetails & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  const { translate, locale } = language;
  const tags = richTagsFor(language);
  return (
    <>
      <Text style={styles.paragraph}>
        {translate.rich('bookingCancellation.mixedIntro', {
          total: formatCurrency(total, locale),
          ...tags,
        })}
      </Text>
      <Text style={styles.listItem}>
        •{' '}
        {pending ? (
          <PendingOnlineRefundSentence amount={stripe} language={language} />
        ) : (
          translate.rich('bookingCancellation.mixedOnlineDone', {
            amount: formatCurrency(stripe, locale),
            ...tags,
          })
        )}
      </Text>
      <Text style={styles.listItem}>
        •{' '}
        {translate.rich('bookingCancellation.mixedCash', {
          amount: formatCurrency(cash, locale),
          ...tags,
        })}
      </Text>
    </>
  );
};

const getRefundContent = (
  refundDetails: RefundDetails,
  language: EmailLanguage,
): React.ReactNode => {
  const { total, stripe, cash, pending = false } = refundDetails;

  if (total === 0) {
    return <NoRefundMessage language={language} />;
  }
  if (stripe > 0 && cash === 0) {
    return <OnlineOnlyRefundMessage amount={stripe} pending={pending} language={language} />;
  }
  if (cash > 0 && stripe === 0) {
    return <CashOnlyRefundMessage amount={cash} language={language} />;
  }
  if (stripe > 0 && cash > 0) {
    return <MixedRefundMessage {...refundDetails} language={language} />;
  }
  return null;
};

const RefundSection = ({
  refundDetails,
  language,
}: { refundDetails: RefundDetails } & LanguageProps) => (
  <Section style={baseStyles.refundSection}>{getRefundContent(refundDetails, language)}</Section>
);

const QuestionsSection = ({ branding, language }: { branding: EmailBranding } & LanguageProps) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.infoSection}>
      <Text style={styles.paragraph}>
        {language.translate.rich('bookingCancellation.questions', {
          withPhone: branding.companyPhone ? 'yes' : 'no',
          companyEmail: branding.companyEmail,
          companyPhone: branding.companyPhone,
          link: (chunks) => (
            <a href={`mailto:${branding.companyEmail}`} style={styles.link}>
              {chunks}
            </a>
          ),
          ...richTagsFor(language),
        })}
      </Text>
    </Section>
  );
};

// ============================================
// Booking Cancellation Email Component
// ============================================

export const BookingCancellationEmail = ({
  customerName,
  bookingNumber,
  refundDetails,
  branding,
  language = DUTCH_EMAIL_LANGUAGE,
}: BookingCancellationEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);

  return (
    <EmailLayout
      previewText={translate('bookingCancellation.preview', { bookingNumber })}
      headerTitle={translate('bookingCancellation.headerTitle')}
      branding={branding}
      language={language}
    >
      <Text style={styles.greeting}>{translate('common.greeting', { name: customerName })}</Text>
      <Text style={styles.paragraph}>
        {translate.rich('bookingCancellation.cancelled', {
          bookingNumber,
          ...richTagsFor(language),
        })}
      </Text>
      <RefundSection refundDetails={refundDetails} language={language} />
      <QuestionsSection branding={branding} language={language} />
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

  refundSection: {
    marginBottom: '32px',
  },

  listItem: {
    color: '#4B5563',
    fontSize: '16px',
    lineHeight: '26px',
    margin: '0 0 12px 0',
    paddingLeft: '8px',
  },

  infoSection: {
    marginBottom: '24px',
  },

  link: {
    color: '#2563EB',
    textDecoration: 'underline',
  },
};

// ============================================
// Exports
// ============================================

export default BookingCancellationEmail;
export type { BookingCancellationEmailProps, RefundDetails };
