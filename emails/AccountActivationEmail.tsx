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

interface AccountActivationEmailProps {
  firstName: string;
  tripName: string;
  activationLink: string;
  organisationName: string;
  organisationEmail: string;
  organisationPhone?: string;
}

export const AccountActivationEmail = ({
  firstName,
  tripName,
  activationLink,
  organisationName,
  organisationEmail,
  organisationPhone,
}: AccountActivationEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Activeer je account voor {tripName}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Activeer je account</Heading>
          
          <Text style={text}>
            Beste {firstName},
          </Text>
          
          <Text style={text}>
            Je reisschema voor <strong>{tripName}</strong> is nu beschikbaar! 
            We hebben een persoonlijk account voor je aangemaakt zodat je toegang hebt tot alle informatie over je reis.
          </Text>

          <Section style={section}>
            <Text style={text}>
              Klik op de onderstaande knop om je account te activeren en een wachtwoord in te stellen:
            </Text>
            <Link href={activationLink} style={button}>
              Activeer mijn account
            </Link>
            <Text style={smallText}>
              Of kopieer deze link in je browser: <Link href={activationLink} style={link}>{activationLink}</Link>
            </Text>
          </Section>

          <Section style={section}>
            <Text style={text}>
              Na activatie kun je:
            </Text>
            <ul style={list}>
              <li>Je reisschema bekijken</li>
              <li>Belangrijke documenten downloaden</li>
              <li>Reisinformatie en updates ontvangen</li>
              <li>Contact opnemen met je reisorganisatie</li>
            </ul>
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

export default AccountActivationEmail;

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

const list = {
  color: '#333',
  fontSize: '16px',
  lineHeight: '26px',
  margin: '0 0 16px',
  paddingLeft: '20px',
};

const footer = {
  color: '#666',
  fontSize: '14px',
  lineHeight: '24px',
  margin: '32px 0 0',
  padding: '0 48px',
};

