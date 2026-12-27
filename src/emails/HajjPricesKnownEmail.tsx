import * as React from 'react';

import { Text } from '@react-email/components';

import { directedStyles } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #764: "de prijzen zijn bekend", once, to an address that asked for it on the Hajj page.

export interface HajjPricesKnownEmailProps {
  branding: EmailBranding;
  seasonLabel: string;
  /** The page of the season. */
  pageUrl: string;
  /** The recipient's language; without one the e-mail is Dutch. */
  language?: EmailLanguage;
}

/** The subject line of the mail (the inbox subject). */
export const hajjPricesKnownSubject = (params: {
  seasonLabel: string;
  language: EmailLanguage;
}): string =>
  params.language.translate('hajjPricesKnown.subject', { seasonLabel: params.seasonLabel });

const PARAGRAPHS = ['greeting', 'intro', 'once', 'question'] as const;

export const HajjPricesKnownEmail = ({
  language = DUTCH_EMAIL_LANGUAGE,
  ...props
}: HajjPricesKnownEmailProps) => {
  const { translate } = language;
  const styles = directedStyles(baseStyles, language);
  return (
    <EmailLayout
      previewText={translate('hajjPricesKnown.preview')}
      headerTitle={translate('hajjPricesKnown.headerTitle')}
      branding={props.branding}
      language={language}
      cta={{ text: translate('hajjPricesKnown.cta'), link: props.pageUrl }}
    >
      {PARAGRAPHS.map((name) => (
        <Text key={name} style={styles.paragraph}>
          {translate(`hajjPricesKnown.${name}`, { seasonLabel: props.seasonLabel })}
        </Text>
      ))}
    </EmailLayout>
  );
};

const baseStyles = {
  paragraph: { color: '#374151', fontSize: '16px', lineHeight: '26px', margin: '0 0 16px 0' },
};
