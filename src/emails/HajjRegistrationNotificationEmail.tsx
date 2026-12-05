import * as React from 'react';

import { Section, Text } from '@react-email/components';

import EmailLayout, { type EmailBranding } from './EmailLayout';

// Card #683 (D9): to organizations.email for every new Hajj registration. Deliberately without
// passport data, dates of birth, addresses or attachments: the details stay behind the login.

export interface HajjRegistrationNotificationEmailProps {
  branding: EmailBranding;
  registrationNumber: string;
  seasonLabel: string;
  contactName: string;
  personCount: number;
  dashboardUrl: string;
}

function personsLabel(count: number): string {
  return count === 1 ? '1 persoon' : `${count} personen`;
}

export const HajjRegistrationNotificationEmail = (
  props: HajjRegistrationNotificationEmailProps,
) => (
  <EmailLayout
    previewText={`Nieuwe hadj-registratie ${props.registrationNumber} (${personsLabel(props.personCount)})`}
    headerTitle="Nieuwe hadj-registratie"
    branding={props.branding}
    cta={{ text: 'Bekijk de registratie', link: props.dashboardUrl }}
  >
    <Text style={styles.paragraph}>
      Er is een nieuwe vooraanmelding binnengekomen voor {props.seasonLabel}.
    </Text>
    <Section style={styles.box}>
      <Text style={styles.label}>Aanmeldnummer</Text>
      <Text style={styles.value}>{props.registrationNumber}</Text>
      <Text style={styles.label}>Contactpersoon</Text>
      <Text style={styles.value}>{props.contactName}</Text>
      <Text style={styles.label}>Aantal personen</Text>
      <Text style={styles.value}>{personsLabel(props.personCount)}</Text>
    </Section>
    <Text style={styles.paragraph}>
      Log in op Rihlaah om de gegevens en documenten te bekijken.
    </Text>
  </EmailLayout>
);

const styles = {
  paragraph: { color: '#374151', fontSize: '16px', lineHeight: '24px', margin: '0 0 16px 0' },
  box: {
    backgroundColor: '#F9FAFB',
    border: '1px solid #E5E7EB',
    borderRadius: '8px',
    margin: '0 0 24px 0',
    padding: '16px 20px',
  },
  label: { color: '#6B7280', fontSize: '13px', margin: '0' },
  value: { color: '#111827', fontSize: '16px', fontWeight: '600' as const, margin: '0 0 12px 0' },
};

export default HajjRegistrationNotificationEmail;
