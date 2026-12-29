import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { directionAttributes, ltr } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

// Cards #769 and #830: asks the main booker of a Hajj registration, through a personal link, whether
// they bought a package (step 1) or for the details of the travellers (step 2). The reminder is the
// same mail with another opening. No passport data.

/** The texts of each mail in the `email` catalog. */
const MAIL_TEXTS = { package_check: 'hajjPackageRequest', details: 'hajjDetailsRequest' } as const;

export interface HajjPackageRequestEmailProps {
  branding: EmailBranding;
  contactName: string;
  registrationNumber: string;
  /** The season as the organisation names it (typed text, not translated). */
  seasonLabel: string;
  /** The personal page; it holds the access token. */
  packageUrl: string;
  step: HajjRequestStep;
  reminder: boolean;
  /** Card #764: what the customer handed in is not complete; one line per missing detail. */
  missing?: string[];
  /** The recipient's language; without one the e-mail is Dutch. */
  language?: EmailLanguage;
}

type MailText = 'subject' | 'preview' | 'headerTitle' | 'cta' | 'intro';

const MISSING_KEYS: Record<MailText, string> = {
  subject: 'hajjDetailsRequest.missingSubject',
  preview: 'hajjDetailsRequest.missingPreview',
  headerTitle: 'hajjDetailsRequest.missingHeaderTitle',
  cta: 'hajjDetailsRequest.missingCta',
  intro: 'hajjDetailsRequest.missingIntro',
};
const REMINDER_KEYS: Partial<Record<MailText, string>> = {
  subject: 'reminderSubject',
  intro: 'reminderIntro',
};

type MailKind = Pick<HajjPackageRequestEmailProps, 'step' | 'reminder' | 'missing'>;

/** The catalog key of a text: a request, its reminder, or a request for what is still missing. */
function textKey({ step, reminder, missing }: MailKind, text: MailText): string {
  if (missing?.length) {
    return MISSING_KEYS[text];
  }
  return `${MAIL_TEXTS[step]}.${(reminder && REMINDER_KEYS[text]) || text}`;
}

/** The subject line of the mail (the inbox subject). */
export const hajjPackageRequestSubject = (
  params: MailKind & {
    seasonLabel: string;
    registrationNumber: string;
    language: EmailLanguage;
  },
): string =>
  params.language.translate(textKey(params, 'subject'), {
    seasonLabel: params.seasonLabel,
    registrationNumber: params.registrationNumber,
  });

type RequestProps = HajjPackageRequestEmailProps & { language: EmailLanguage };

const MissingDetails = ({ missing = [], language }: RequestProps) => {
  const styles = directedStyles(baseStyles, language);
  return missing.length ? (
    <Section style={styles.box} {...directionAttributes(language)}>
      {missing.map((line) => (
        <Text key={line} style={styles.line}>
          • {line}
        </Text>
      ))}
    </Section>
  ) : null;
};

/** What to do: the details mail also says what to keep at hand. */
const Instructions = (props: RequestProps) => {
  const { translate } = props.language;
  const styles = directedStyles(baseStyles, props.language);
  const isDetails = props.step === 'details';
  const keys = isDetails
    ? [...(props.missing?.length ? [] : ['hajjDetailsRequest.what']), 'hajjDetailsRequest.extra']
    : ['hajjPackageRequest.what'];
  return [...keys, 'hajjPackageRequest.personal', 'hajjPackageRequest.question'].map((key) => (
    <Text key={key} style={styles.paragraph}>
      {translate(key)}
    </Text>
  ));
};

export const HajjPackageRequestEmail = ({
  language = DUTCH_EMAIL_LANGUAGE,
  ...rest
}: HajjPackageRequestEmailProps) => {
  const props = { ...rest, language };
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  return (
    <EmailLayout
      previewText={translate(textKey(props, 'preview'))}
      headerTitle={translate(textKey(props, 'headerTitle'))}
      branding={props.branding}
      language={language}
      cta={{ text: translate(textKey(props, 'cta')), link: props.packageUrl }}
    >
      <Text style={styles.paragraph}>
        {translate('common.greeting', { name: props.contactName })}
      </Text>
      <Text style={styles.paragraph}>
        {translate(textKey(props, 'intro'), { seasonLabel: props.seasonLabel })}
      </Text>
      <MissingDetails {...props} />
      <Section style={styles.box} {...directionAttributes(language)}>
        <Text style={styles.label}>{translate('hajjPackageRequest.numberLabel')}</Text>
        <Text style={styles.number}>{ltr(language, props.registrationNumber)}</Text>
      </Section>
      <Instructions {...props} />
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
  line: { color: '#111827', fontSize: '16px', lineHeight: '24px', margin: '0' },
  label: { color: '#6B7280', fontSize: '13px', margin: '0' },
  number: { color: '#111827', fontSize: '22px', fontWeight: '700' as const, margin: '0' },
};

export default HajjPackageRequestEmail;
