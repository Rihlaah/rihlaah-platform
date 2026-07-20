import * as React from 'react';

import { Column, Row, Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

export interface PassportExpiryEmailProps {
  pilgrimName: string;
  tripName: string;
  passportExpiryDate: string;
  requiredExpiryDate: string;
  branding: EmailBranding;
}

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

export const PassportExpiryEmail = ({
  pilgrimName,
  tripName,
  passportExpiryDate,
  requiredExpiryDate,
  branding,
}: PassportExpiryEmailProps) => (
  <EmailLayout
    previewText={`Actie vereist: uw paspoort verloopt te vroeg voor ${tripName}`}
    headerTitle="Paspoort actie vereist"
    branding={branding}
  >
    <Text style={styles.greeting}>Beste {pilgrimName},</Text>
    <Text style={styles.paragraph}>
      Bedankt voor het invullen van uw reisgegevens voor <strong>{tripName}</strong>. We hebben
      geconstateerd dat uw paspoort niet lang genoeg geldig is voor deze reis.
    </Text>
    <PassportDetailsSection
      passportExpiryDate={passportExpiryDate}
      requiredExpiryDate={requiredExpiryDate}
    />
    <Text style={styles.paragraph}>
      Voor internationale reizen is het vereist dat uw paspoort minimaal{' '}
      <strong>6 maanden geldig</strong> is na terugkomst. Wij adviseren u zo spoedig mogelijk een
      nieuw paspoort aan te vragen bij de gemeente.
    </Text>
    <Text style={styles.paragraph}>
      Zodra u een nieuw paspoort heeft, kunt u contact opnemen met ons zodat wij uw gegevens kunnen
      bijwerken.
    </Text>
  </EmailLayout>
);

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
};

export default PassportExpiryEmail;
