import * as React from 'react';

import { Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #763: "Verder op een ander apparaat". The link opens the season page at the step where the
// visitor was. It carries no name, passport number or photo.

export interface HajjProgressLinkEmailProps {
  branding: EmailBranding;
  /** The season as the organisation names it (typed text, not translated). */
  seasonLabel: string;
  progressUrl: string;
  language?: EmailLanguage;
}

export const hajjProgressLinkSubject = (seasonLabel: string, language: EmailLanguage): string =>
  language.translate('hajjProgressLink.subject', { seasonLabel });

export const HajjProgressLinkEmail = ({
  branding,
  seasonLabel,
  progressUrl,
  language = DUTCH_EMAIL_LANGUAGE,
}: HajjProgressLinkEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  return (
    <EmailLayout
      previewText={translate('hajjProgressLink.preview', { seasonLabel })}
      headerTitle={translate('hajjProgressLink.headerTitle')}
      branding={branding}
      language={language}
      cta={{ text: translate('hajjProgressLink.cta'), link: progressUrl }}
    >
      <Text style={styles.paragraph}>
        {translate('hajjProgressLink.intro', { companyName: branding.companyName })}
      </Text>
      <Text style={styles.paragraph}>{translate('hajjProgressLink.privacy')}</Text>
      <Text style={styles.paragraph}>{translate('hajjProgressLink.notRequested')}</Text>
    </EmailLayout>
  );
};

const baseStyles = {
  paragraph: { color: '#374151', fontSize: '16px', lineHeight: '24px', margin: '0 0 16px 0' },
};

export default HajjProgressLinkEmail;
