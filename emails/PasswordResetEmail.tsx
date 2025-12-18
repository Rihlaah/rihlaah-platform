import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import * as React from 'react';

interface PasswordResetEmailProps {
  firstName: string;
  resetLink: string;
  organisationName: string;
  organisationEmail: string;
  organisationPhone?: string;
}

export const PasswordResetEmail = ({
  firstName,
  resetLink,
  organisationName,
  organisationEmail,
  organisationPhone,
}: PasswordResetEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Stel een nieuw wachtwoord in voor je account</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Nieuw wachtwoord instellen</Heading>
          
          <Text style={text}>
            Beste {firstName},
          </Text>
          
          <Text style={text}>
            Je hebt een verzoek ontvangen om een nieuw wachtwoord in te stellen voor je account. 
            Via de onderstaande link kun je een nieuw wachtwoord kiezen.
          </Text>

          <Section style={section}>
            <Link href={resetLink} style={button}>
              Nieuw wachtwoord instellen
            </Link>
            <Text style={smallText}>
              Of kopieer deze link in je browser: <Link href={resetLink} style={link}>{resetLink}</Link>
            </Text>
          </Section>

          <Section style={section}>
            <Text style={warningText}>
              <strong>Let op:</strong> Deze link is 24 uur geldig. Na het instellen van je wachtwoord kun je inloggen op je persoonlijke portaal.
            </Text>
          </Section>

          <Section style={section}>
            <Text style={text}>
              Heb je dit verzoek niet gedaan? Dan kun je deze e-mail negeren. 
              Je account blijft veilig en er wordt niets gewijzigd.
            </Text>
          </Section>

          <Section style={section}>
            <Heading style={h2}>Contact</Heading>
            <Text style={text}>
              Heeft u vragen? Neem gerust contact met ons op:
            </Text>
            <Text style={text}>
              <strong>{organisationName}</strong>
            </Text>
            <Text style={text}>
              E-mail: <Link href={`mailto:${organisationEmail}`} style={link}>{organisationEmail}</Link>
            </Text>
            {organisationPhone && (
              <Text style={text}>
                Telefoon: {organisationPhone}
              </Text>
            )}
          </Section>

          <Text style={footer}>
            Met vriendelijke groet,<br />
            Het team van {organisationName}
          </Text>
        </Container>
      </Body>
    </Html>
  );
};

export default PasswordResetEmail;

const main = {
  backgroundColor: '#f6f9fc',
  fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: '#ffffff',
  margin: '0 auto',
  padding: '20px 0 48px',
  marginBottom: '64px',
};

const h1 = {
  color: '#333',
  fontSize: '24px',
  fontWeight: 'bold',
  margin: '40px 0',
  padding: '0',
};

const h2 = {
  color: '#333',
  fontSize: '18px',
  fontWeight: 'bold',
  margin: '24px 0 12px',
  padding: '0',
};

const text = {
  color: '#333',
  fontSize: '16px',
  lineHeight: '26px',
  margin: '0 0 16px',
};

const smallText = {
  color: '#666',
  fontSize: '14px',
  lineHeight: '20px',
  margin: '8px 0',
};

const warningText = {
  color: '#856404',
  backgroundColor: '#fff3cd',
  fontSize: '14px',
  lineHeight: '22px',
  margin: '0 0 16px',
  padding: '12px 16px',
  borderRadius: '4px',
};

const section = {
  padding: '0 48px',
  marginBottom: '24px',
};

const button = {
  backgroundColor: '#007ee6',
  borderRadius: '4px',
  color: '#fff',
  fontSize: '16px',
  fontWeight: 'bold',
  textDecoration: 'none',
  textAlign: 'center' as const,
  display: 'block',
  padding: '12px 24px',
  margin: '16px 0',
};

const link = {
  color: '#007ee6',
  textDecoration: 'underline',
};

const footer = {
  color: '#666',
  fontSize: '14px',
  lineHeight: '24px',
  margin: '32px 0 0',
  padding: '0 48px',
};

