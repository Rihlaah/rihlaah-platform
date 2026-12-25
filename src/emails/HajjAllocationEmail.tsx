import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCalendarDate } from '@/lib/i18n/format';

import { directionAttributes, isolated, ltr } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #772: "U bent ingedeeld op [reis]", to the main applicant after the registration was
// converted to the trip of its package. No passport data.

export interface HajjAllocationEmailProps {
  branding: EmailBranding;
  contactName: string;
  registrationNumber: string;
  /** The trip as the organisation names it (typed text, not translated). */
  tripName: string;
  /** Calendar days (`yyyy-mm-dd`); null when the trip has none. */
  startDate: string | null;
  endDate: string | null;
  /** The recipient's language; without one the e-mail is Dutch. */
  language?: EmailLanguage;
}

type AllocationProps = HajjAllocationEmailProps & { language: EmailLanguage };

const ISO_DATE_LENGTH = 10;

/** The subject line of the mail (the inbox subject). */
export const hajjAllocationSubject = (params: {
  tripName: string;
  language: EmailLanguage;
}): string => params.language.translate('hajjAllocation.subject', { tripName: params.tripName });

const TripBlock = (props: AllocationProps) => {
  const { language } = props;
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  const dates = [
    { label: translate('hajjAllocation.departureLabel'), date: props.startDate },
    { label: translate('hajjAllocation.returnLabel'), date: props.endDate },
  ];
  return (
    <Section style={styles.box} {...directionAttributes(language)}>
      <Text style={styles.label}>{translate('hajjAllocation.numberLabel')}</Text>
      <Text style={styles.number}>{ltr(language, props.registrationNumber)}</Text>
      <Text style={styles.label}>{translate('hajjAllocation.tripLabel')}</Text>
      <Text style={styles.value}>{isolated(language, props.tripName)}</Text>
      {dates.map(({ label, date }) =>
        date ? (
          <React.Fragment key={label}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.value}>
              {formatCalendarDate(date.slice(0, ISO_DATE_LENGTH), language.locale)}
            </Text>
          </React.Fragment>
        ) : null,
      )}
    </Section>
  );
};

export const HajjAllocationEmail = ({
  language = DUTCH_EMAIL_LANGUAGE,
  ...props
}: HajjAllocationEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  const values = { companyName: props.branding.companyName, tripName: props.tripName };
  return (
    <EmailLayout
      previewText={translate('hajjAllocation.preview', values)}
      headerTitle={translate('hajjAllocation.headerTitle')}
      branding={props.branding}
      language={language}
    >
      <Text style={styles.paragraph}>
        {translate('common.greeting', { name: props.contactName })}
      </Text>
      <Text style={styles.paragraph}>{translate('hajjAllocation.intro', values)}</Text>
      <TripBlock {...props} language={language} />
      <Text style={styles.paragraph}>{translate('hajjAllocation.question')}</Text>
    </EmailLayout>
  );
};

const baseStyles = {
  paragraph: { color: '#374151', fontSize: '16px', lineHeight: '24px', margin: '0 0 16px 0' },
  box: {
    backgroundColor: '#F9FAFB',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    margin: '0 0 24px 0',
    padding: '16px 20px',
  },
  label: { color: '#6B7280', fontSize: '13px', margin: '0' },
  number: { color: '#111827', fontSize: '22px', fontWeight: '700' as const, margin: '0 0 12px 0' },
  value: { color: '#111827', fontSize: '16px', margin: '0 0 12px 0' },
};

export default HajjAllocationEmail;
