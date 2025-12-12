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

interface BookingConfirmationEmailProps {
  customerName: string;
  bookingNumber: string;
  tripName: string;
  startDate: string;
  endDate: string;
  pilgrimCount: number;
  totalAmount: string;
  depositAmount?: string;
  outstandingAmount?: string;
  organisationName: string;
  organisationEmail: string;
  organisationPhone?: string;
  portalLink: string;
}

export const BookingConfirmationEmail = ({
  customerName,
  bookingNumber,
  tripName,
  startDate,
  endDate,
  pilgrimCount,
  totalAmount,
  depositAmount,
  outstandingAmount,
  organisationName,
  organisationEmail,
  organisationPhone,
  portalLink,
}: BookingConfirmationEmailProps) => {
  return (
    <Html>
      <Head />
      <Preview>Uw boeking {bookingNumber} is bevestigd</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Boeking Bevestigd</Heading>
          
          <Text style={text}>
            Beste {customerName},
          </Text>
          
          <Text style={text}>
            Uw boeking is succesvol bevestigd! Hieronder vindt u de details van uw boeking.
          </Text>

          <Section style={section}>
            <Heading style={h2}>Boekingsdetails</Heading>
            <Text style={label}>Boekingsnummer:</Text>
            <Text style={value}>{bookingNumber}</Text>
            
            <Text style={label}>Reis:</Text>
            <Text style={value}>{tripName}</Text>
            
            <Text style={label}>Reisperiode:</Text>
            <Text style={value}>{startDate} t/m {endDate}</Text>
            
            <Text style={label}>Aantal pelgrims:</Text>
            <Text style={value}>{pilgrimCount}</Text>
          </Section>

          <Section style={section}>
            <Heading style={h2}>Financiële Overzicht</Heading>
            <Text style={label}>Totaalbedrag:</Text>
            <Text style={value}>{totalAmount}</Text>
            
            {depositAmount && (
              <>
                <Text style={label}>Aanbetaling:</Text>
                <Text style={value}>{depositAmount}</Text>
              </>
            )}
            
            {outstandingAmount && (
              <>
                <Text style={label}>Openstaand bedrag:</Text>
                <Text style={value}>{outstandingAmount}</Text>
              </>
            )}
          </Section>

          <Section style={section}>
            <Text style={text}>
              U kunt uw boeking bekijken en beheren via uw persoonlijke portal:
            </Text>
            <Link href={portalLink} style={button}>
              Bekijk mijn boeking
            </Link>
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

export default BookingConfirmationEmail;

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

const section = {
  padding: '0 48px',
  marginBottom: '24px',
};

const label = {
  color: '#666',
  fontSize: '14px',
  fontWeight: 'bold',
  margin: '8px 0 4px',
};

const value = {
  color: '#333',
  fontSize: '16px',
  margin: '0 0 16px',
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

