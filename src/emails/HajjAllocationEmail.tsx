import * as React from 'react';

import { Column, Row, Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCalendarDate } from '@/lib/i18n/format';

import { directionAttributes, isolated, ltr } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// Cards #772 and #764: "Welkom op je hadj-reis", to the main applicant after the registration was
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
  /** Everyone who was placed, the main applicant first. */
  travellerNames: string[];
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

type Fact = { label: string; value: React.ReactNode };

const FactCell = ({ fact, language }: { fact: Fact; language: EmailLanguage }) => {
  const styles = directedStyles(baseStyles, language);
  return (
    <Column style={styles.cell}>
      <Text style={styles.label}>{fact.label}</Text>
      <Text style={styles.value}>{fact.value}</Text>
    </Column>
  );
};

function factRows(props: AllocationProps): Fact[][] {
  const { language, startDate, endDate } = props;
  const { translate } = language;
  const dateFacts = [
    { label: translate('hajjAllocation.departureLabel'), date: startDate },
    { label: translate('hajjAllocation.returnLabel'), date: endDate },
  ].flatMap(({ label, date }) =>
    date
      ? [{ label, value: formatCalendarDate(date.slice(0, ISO_DATE_LENGTH), language.locale) }]
      : [],
  );
  const names = props.travellerNames.join(', ');
  return [
    [
      { label: translate('hajjAllocation.tripLabel'), value: isolated(language, props.tripName) },
      { label: translate('hajjAllocation.travellersLabel'), value: isolated(language, names) },
    ],
    dateFacts,
  ].filter((facts) => facts.length > 0);
}

const TripBlock = (props: AllocationProps) => {
  const { language } = props;
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.box} {...directionAttributes(language)}>
      <Text style={styles.label}>{language.translate('hajjAllocation.numberLabel')}</Text>
      <Text style={styles.number}>{ltr(language, props.registrationNumber)}</Text>
      {factRows(props).map((facts) => (
        <Row key={facts[0].label}>
          {facts.map((fact) => (
            <FactCell key={fact.label} fact={fact} language={language} />
          ))}
        </Row>
      ))}
    </Section>
  );
};

const NEXT_STEPS = ['trip', 'app', 'details'] as const;

/** "Hoe gaat het verder?", in three numbered steps. */
const NextSteps = ({ language }: { language: EmailLanguage }) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  return (
    <Section style={styles.steps} {...directionAttributes(language)}>
      <Text style={styles.heading}>{translate('hajjAllocation.nextTitle')}</Text>
      {NEXT_STEPS.map((step, index) => (
        <Row key={step}>
          <Column style={styles.stepNumberCell}>
            <Text style={styles.stepNumber}>{index + 1}</Text>
          </Column>
          <Column style={styles.stepCell}>
            <Text style={styles.stepTitle}>{translate(`hajjAllocation.next.${step}.title`)}</Text>
            <Text style={styles.stepText}>{translate(`hajjAllocation.next.${step}.text`)}</Text>
          </Column>
        </Row>
      ))}
    </Section>
  );
};

export const HajjAllocationEmail = ({
  language = DUTCH_EMAIL_LANGUAGE,
  ...props
}: HajjAllocationEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  const values = { tripName: props.tripName };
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
      <Text style={styles.paragraph}>
        {translate.rich('hajjAllocation.intro', {
          ...values,
          strong: (chunks) => <strong>{chunks}</strong>,
        })}
      </Text>
      <TripBlock {...props} language={language} />
      <NextSteps language={language} />
      <Text style={styles.paragraph}>{translate('hajjAllocation.question')}</Text>
      <Text style={styles.paragraph}>
        {translate('hajjAllocation.regards')}
        <br />
        {props.branding.companyName}
      </Text>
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
  cell: { width: '50%', verticalAlign: 'top' as const },
  steps: { margin: '0 0 8px 0' },
  heading: { color: '#111827', fontSize: '18px', fontWeight: '600' as const, margin: '0 0 12px 0' },
  stepNumberCell: { width: '44px', verticalAlign: 'top' as const },
  stepNumber: {
    width: '28px',
    height: '28px',
    margin: '0',
    borderRadius: '14px',
    backgroundColor: '#F3F4F6',
    color: '#374151',
    fontSize: '14px',
    fontWeight: '600' as const,
    lineHeight: '28px',
    textAlign: 'center' as const,
  },
  stepCell: { verticalAlign: 'top' as const },
  stepTitle: {
    color: '#111827',
    fontSize: '16px',
    fontWeight: '600' as const,
    lineHeight: '28px',
    margin: '0',
  },
  stepText: { color: '#374151', fontSize: '16px', lineHeight: '26px', margin: '0 0 16px 0' },
};

export default HajjAllocationEmail;
