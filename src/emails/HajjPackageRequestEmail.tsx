import * as React from 'react';

import { Section, Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import { directionAttributes, ltr } from './EmailBidi';
import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #769: asks the main booker of a Hajj registration for the package details, through a
// personal link; the reminder is the same mail with another opening. No passport data.

export interface HajjPackageRequestEmailProps {
  branding: EmailBranding;
  contactName: string;
  registrationNumber: string;
  /** The season as the organisation names it (typed text, not translated). */
  seasonLabel: string;
  /** The personal page; it holds the access token. */
  packageUrl: string;
  reminder: boolean;
  /** The recipient's language; without one the e-mail is Dutch. */
  language?: EmailLanguage;
}

/** The subject line of the mail (the inbox subject). */
export const hajjPackageRequestSubject = (params: {
  seasonLabel: string;
  registrationNumber: string;
  reminder: boolean;
  language: EmailLanguage;
}): string =>
  params.language.translate(
    params.reminder ? 'hajjPackageRequest.reminderSubject' : 'hajjPackageRequest.subject',
    { seasonLabel: params.seasonLabel, registrationNumber: params.registrationNumber },
  );

export const HajjPackageRequestEmail = ({
  language = DUTCH_EMAIL_LANGUAGE,
  ...props
}: HajjPackageRequestEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  const values = { companyName: props.branding.companyName, seasonLabel: props.seasonLabel };
  return (
    <EmailLayout
      previewText={translate('hajjPackageRequest.preview')}
      headerTitle={translate('hajjPackageRequest.headerTitle')}
      branding={props.branding}
      language={language}
      cta={{ text: translate('hajjPackageRequest.cta'), link: props.packageUrl }}
    >
      <Text style={styles.paragraph}>
        {translate('common.greeting', { name: props.contactName })}
      </Text>
      <Text style={styles.paragraph}>
        {translate(
          props.reminder ? 'hajjPackageRequest.reminderIntro' : 'hajjPackageRequest.intro',
          values,
        )}
      </Text>
      <Section style={styles.box} {...directionAttributes(language)}>
        <Text style={styles.label}>{translate('hajjPackageRequest.numberLabel')}</Text>
        <Text style={styles.number}>{ltr(language, props.registrationNumber)}</Text>
      </Section>
      <Text style={styles.paragraph}>{translate('hajjPackageRequest.what')}</Text>
      <Text style={styles.paragraph}>{translate('hajjPackageRequest.noPackage')}</Text>
      <Text style={styles.paragraph}>{translate('hajjPackageRequest.personal')}</Text>
      <Text style={styles.paragraph}>{translate('hajjPackageRequest.question')}</Text>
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
  number: { color: '#111827', fontSize: '22px', fontWeight: '700' as const, margin: '0' },
};

export default HajjPackageRequestEmail;
