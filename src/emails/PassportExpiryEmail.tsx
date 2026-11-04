import * as React from 'react';

import { Button, Column, Row, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

export interface PassportExpiryEmailProps {
  pilgrimName: string;
  /** Set when the mail goes to the main booker about a dependent pilgrim. */
  mainBookerName?: string | null;
  tripName: string;
  passportExpiryDate: string;
  requiredExpiryDate: string;
  branding: EmailBranding;
  updateLink?: string;
  variant?: 'alert' | 'reminder';
  linkExpiresText?: string;
}

const HEADER_TITLES: Record<'alert' | 'reminder', string> = {
  alert: 'Paspoort actie vereist',
  reminder: 'Herinnering: paspoort bijwerken',
};

const buildPreviewText = (variant: 'alert' | 'reminder', tripName: string): string =>
  variant === 'reminder'
    ? `Herinnering: uw paspoortgegevens voor ${tripName} zijn nog niet bijgewerkt`
    : `Actie vereist: uw paspoort verloopt te vroeg voor ${tripName}`;

const buildDependentPreviewText = (
  variant: 'alert' | 'reminder',
  tripName: string,
  dependentName: string,
): string =>
  variant === 'reminder'
    ? `Herinnering: de paspoortgegevens van ${dependentName} voor ${tripName} zijn nog niet bijgewerkt`
    : `Actie vereist: het paspoort van ${dependentName} verloopt te vroeg voor ${tripName}`;

const PassportDetailsSection = ({
  passportExpiryDate,
  requiredExpiryDate,
}: {
  passportExpiryDate: string;
  requiredExpiryDate: string;
}) => (
  <Section style={styles.warningBox}>
    <Row>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Paspoort geldig tot</Text>
        <Text style={styles.detailValue}>{passportExpiryDate}</Text>
      </Column>
      <Column style={styles.detailColumn}>
        <Text style={styles.detailLabel}>Minimaal vereist tot</Text>
        <Text style={styles.detailValue}>{requiredExpiryDate}</Text>
      </Column>
    </Row>
  </Section>
);

const DependentIntroParagraph = ({
  tripName,
  isReminder,
  dependentName,
}: {
  tripName: string;
  isReminder: boolean;
  dependentName: string;
}) =>
  isReminder ? (
    <Text style={styles.paragraph}>
      Dit is een herinnering. De paspoortgegevens van {dependentName} voor{' '}
      <strong>{tripName}</strong> zijn nog niet bijgewerkt, terwijl het huidige paspoort van{' '}
      {dependentName} niet lang genoeg geldig is voor deze reis.
    </Text>
  ) : (
    <Text style={styles.paragraph}>
      Bedankt voor het invullen van de reisgegevens voor <strong>{tripName}</strong>. We hebben
      geconstateerd dat het paspoort van {dependentName} niet lang genoeg geldig is voor deze reis.
    </Text>
  );

const IntroParagraph = ({ tripName, isReminder }: { tripName: string; isReminder: boolean }) =>
  isReminder ? (
    <Text style={styles.paragraph}>
      Dit is een herinnering. Uw paspoortgegevens voor <strong>{tripName}</strong> zijn nog niet
      bijgewerkt, terwijl uw huidige paspoort niet lang genoeg geldig is voor deze reis.
    </Text>
  ) : (
    <Text style={styles.paragraph}>
      Bedankt voor het invullen van uw reisgegevens voor <strong>{tripName}</strong>. We hebben
      geconstateerd dat uw paspoort niet lang genoeg geldig is voor deze reis.
    </Text>
  );

const UpdateLinkCta = ({
  updateLink,
  linkExpiresText,
  buttonColor,
}: {
  updateLink: string;
  linkExpiresText?: string;
  buttonColor: string;
}) => (
  <Section style={styles.ctaSection}>
    <Button href={updateLink} style={{ ...styles.ctaButton, backgroundColor: buttonColor }}>
      Paspoortgegevens bijwerken
    </Button>
    {linkExpiresText && (
      <Text style={styles.linkExpiresText}>De link verloopt {linkExpiresText}.</Text>
    )}
  </Section>
);

const ValidityRuleParagraph = ({ dependentName }: { dependentName?: string }) =>
  dependentName ? (
    <Text style={styles.paragraph}>
      Voor internationale reizen is het vereist dat het paspoort minimaal{' '}
      <strong>6 maanden geldig</strong> is na terugkomst. Wij adviseren u zo spoedig mogelijk een
      nieuw paspoort voor {dependentName} aan te vragen bij de gemeente.
    </Text>
  ) : (
    <Text style={styles.paragraph}>
      Voor internationale reizen is het vereist dat uw paspoort minimaal{' '}
      <strong>6 maanden geldig</strong> is na terugkomst. Wij adviseren u zo spoedig mogelijk een
      nieuw paspoort aan te vragen bij de gemeente.
    </Text>
  );

const ClosingWithoutLink = ({ dependentName }: { dependentName?: string }) =>
  dependentName ? (
    <Text style={styles.paragraph}>
      Zodra {dependentName} een nieuw paspoort heeft, kunt u contact opnemen met ons zodat wij de
      paspoortgegevens van {dependentName} kunnen bijwerken.
    </Text>
  ) : (
    <Text style={styles.paragraph}>
      Zodra u een nieuw paspoort heeft, kunt u contact opnemen met ons zodat wij uw gegevens kunnen
      bijwerken.
    </Text>
  );

const ClosingLinkParagraph = ({ dependentName }: { dependentName?: string }) =>
  dependentName ? (
    <Text style={styles.paragraph}>
      Heeft {dependentName} al een nieuw paspoort? Geef de nieuwe paspoortgegevens van{' '}
      {dependentName} dan direct door via de knop hieronder. Deze link is 14 dagen geldig.
    </Text>
  ) : (
    <Text style={styles.paragraph}>
      Heeft u al een nieuw paspoort? Geef uw nieuwe paspoortgegevens dan direct door via de knop
      hieronder. Deze link is 14 dagen geldig.
    </Text>
  );

const ClosingSection = ({
  updateLink,
  linkExpiresText,
  buttonColor,
  dependentName,
}: {
  updateLink?: string;
  linkExpiresText?: string;
  buttonColor: string;
  dependentName?: string;
}) => {
  if (!updateLink) {
    return <ClosingWithoutLink dependentName={dependentName} />;
  }

  return (
    <>
      <ClosingLinkParagraph dependentName={dependentName} />
      <UpdateLinkCta
        updateLink={updateLink}
        linkExpiresText={linkExpiresText}
        buttonColor={buttonColor}
      />
    </>
  );
};

const MAIN_BOOKER_FALLBACK_GREETING = 'hoofdboeker';

// A dependent pilgrim has no own e-mail address: the main booker receives the
// mail, is greeted by name and reads about the dependent's passport.
const resolveAudience = (pilgrimName: string, mainBookerName?: string | null) =>
  mainBookerName == null
    ? { greetingName: pilgrimName, dependentName: undefined }
    : { greetingName: mainBookerName || MAIN_BOOKER_FALLBACK_GREETING, dependentName: pilgrimName };

const PassportIntro = (props: {
  variant: 'alert' | 'reminder';
  tripName: string;
  dependentName?: string;
}) => {
  const isReminder = props.variant === 'reminder';
  return props.dependentName ? (
    <DependentIntroParagraph
      tripName={props.tripName}
      isReminder={isReminder}
      dependentName={props.dependentName}
    />
  ) : (
    <IntroParagraph tripName={props.tripName} isReminder={isReminder} />
  );
};

export const PassportExpiryEmail = ({
  pilgrimName,
  mainBookerName,
  tripName,
  passportExpiryDate,
  requiredExpiryDate,
  branding,
  updateLink,
  variant = 'alert',
  linkExpiresText,
}: PassportExpiryEmailProps) => {
  const { greetingName, dependentName } = resolveAudience(pilgrimName, mainBookerName);
  const previewText = dependentName
    ? buildDependentPreviewText(variant, tripName, dependentName)
    : buildPreviewText(variant, tripName);
  return (
    <EmailLayout previewText={previewText} headerTitle={HEADER_TITLES[variant]} branding={branding}>
      <Text style={styles.greeting}>Beste {greetingName},</Text>
      <PassportIntro variant={variant} tripName={tripName} dependentName={dependentName} />
      <PassportDetailsSection
        passportExpiryDate={passportExpiryDate}
        requiredExpiryDate={requiredExpiryDate}
      />
      <ValidityRuleParagraph dependentName={dependentName} />
      <ClosingSection
        updateLink={updateLink}
        linkExpiresText={linkExpiresText}
        buttonColor={branding.buttonColor}
        dependentName={dependentName}
      />
    </EmailLayout>
  );
};

const styles = {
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

  warningBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: '8px',
    padding: '20px',
    marginBottom: '32px',
  },

  detailColumn: {
    paddingRight: '16px',
    paddingBottom: '4px',
  },

  detailLabel: {
    color: '#92400E',
    fontSize: '12px',
    fontWeight: '600' as const,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.05em',
    margin: '0 0 4px 0',
  },

  detailValue: {
    color: '#78350F',
    fontSize: '16px',
    fontWeight: '700' as const,
    margin: '0',
  },

  ctaSection: {
    textAlign: 'center' as const,
    marginBottom: '8px',
  },

  ctaButton: {
    borderRadius: '8px',
    color: '#FFFFFF',
    display: 'inline-block',
    fontSize: '16px',
    fontWeight: '600' as const,
    padding: '14px 32px',
    textAlign: 'center' as const,
    textDecoration: 'none',
  },

  linkExpiresText: {
    color: '#6B7280',
    fontSize: '13px',
    lineHeight: '20px',
    margin: '12px 0 0 0',
    textAlign: 'center' as const,
  },
};

export default PassportExpiryEmail;
