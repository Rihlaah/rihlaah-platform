import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCurrency } from '@/lib/i18n/format';

import { richTagsFor } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

export interface RefundNoticeEmailProps {
  customerName: string;
  bookingNumber: string;
  onlineAmount: number;
  cashAmount: number;
  branding: EmailBranding;
  // Card #703: the recipient's language; without one the e-mail stays Dutch.
  language?: EmailLanguage;
}

/** The subject line, also used as the preview text. */
export function refundNoticeSubject(bookingNumber: string, language: EmailLanguage): string {
  return language.translate('refundNotice.subject', { bookingNumber });
}

export const RefundNoticeEmail = ({
  customerName,
  bookingNumber,
  onlineAmount,
  cashAmount,
  branding,
  language = DUTCH_EMAIL_LANGUAGE,
}: RefundNoticeEmailProps) => {
  const { translate, locale } = language;
  const tags = richTagsFor(language);
  return (
    <EmailLayout
      previewText={refundNoticeSubject(bookingNumber, language)}
      headerTitle={translate('refundNotice.headerTitle')}
      branding={branding}
      language={language}
    >
      <Text style={styles.paragraph}>{translate('common.greeting', { name: customerName })}</Text>
      <Text style={styles.paragraph}>
        {translate.rich('refundNotice.intro', { bookingNumber, ...tags })}
      </Text>
      <Section>
        {onlineAmount > 0 && (
          <Text style={styles.paragraph}>
            {translate.rich('refundNotice.online', {
              amount: formatCurrency(onlineAmount, locale),
              ...tags,
            })}
          </Text>
        )}
        {cashAmount > 0 && (
          <Text style={styles.paragraph}>
            {translate.rich('refundNotice.cash', {
              amount: formatCurrency(cashAmount, locale),
              companyName: branding.companyName,
              ...tags,
            })}
          </Text>
        )}
      </Section>
    </EmailLayout>
  );
};

const styles = {
  paragraph: { color: '#4B5563', fontSize: '16px', lineHeight: '26px', margin: '0 0 16px 0' },
};
