import * as React from 'react';

import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';

// Card #757: the mail a form of a client site (contact, visit, vacancy) sends to the organization.
// Every value is typed by a visitor: it is only ever rendered as text (React escapes it), never as HTML.

export interface SiteFormMessageField {
  label: string;
  value: string;
}

export interface SiteFormMessageStyle {
  name: string;
  logoUrl?: string;
  colors?: { background?: string; accent?: string; text?: string };
}

export interface SiteFormMessageEmailProps {
  formTitle: string;
  fields: SiteFormMessageField[];
  organizationName: string;
  sentAt: Date;
  visitorName?: string;
  replyTo?: string;
  pageUrl?: string;
  /** The file name of the attachment on this mail, when the form sent one. */
  attachmentName?: string;
  style?: SiteFormMessageStyle;
}

const DEFAULT_BACKGROUND = '#FFFFFF';
const DEFAULT_ACCENT = '#D4A574';
const DEFAULT_TEXT = '#1f2937';
const AMSTERDAM_TIME_ZONE = 'Europe/Amsterdam';
const LINE_BREAK = /\r\n|\r|\n/;
const HTTPS_PREFIX = 'https://';
const LOGO_MAX_HEIGHT_PX = 64;
const MAX_SUBJECT_LENGTH = 150;

interface Palette {
  background: string;
  accent: string;
  text: string;
}

const paletteOf = (style?: SiteFormMessageStyle): Palette => ({
  background: style?.colors?.background ?? DEFAULT_BACKGROUND,
  accent: style?.colors?.accent ?? DEFAULT_ACCENT,
  text: style?.colors?.text ?? DEFAULT_TEXT,
});

/** The send time as the organization reads it: Amsterdam time, 24 hours. */
export const formatSentAt = (sentAt: Date): string =>
  new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: AMSTERDAM_TIME_ZONE,
  }).format(sentAt);

/** The subject line: `<form title> via <site name or organization name>`, at most 150 characters. */
export const siteFormMessageSubject = (params: { formTitle: string; siteName: string }): string =>
  `${params.formTitle} via ${params.siteName}`.slice(0, MAX_SUBJECT_LENGTH);

const MultilineText = ({ value }: { value: string }) => {
  const lines = value.split(LINE_BREAK);
  return (
    <>
      {lines.map((line, index) => (
        <React.Fragment key={`${index}-${line}`}>
          {index > 0 && <br />}
          {line}
        </React.Fragment>
      ))}
    </>
  );
};

const Logo = ({ url, name }: { url?: string; name: string }) =>
  url?.startsWith(HTTPS_PREFIX) ? (
    <Img src={url} alt={name} style={{ maxHeight: LOGO_MAX_HEIGHT_PX, margin: '0 0 16px' }} />
  ) : null;

const FieldRow = ({ field, palette }: { field: SiteFormMessageField; palette: Palette }) => (
  <Section style={{ borderTop: `1px solid ${palette.accent}`, padding: '10px 0' }}>
    <Text style={{ margin: 0, fontSize: 12, color: palette.accent, textTransform: 'uppercase' }}>
      {field.label}
    </Text>
    <Text style={{ margin: '4px 0 0', fontSize: 15, color: palette.text }}>
      <MultilineText value={field.value} />
    </Text>
  </Section>
);

const MetaLine = ({
  label,
  value,
  palette,
}: {
  label: string;
  value: string;
  palette: Palette;
}) => (
  <Text style={{ margin: '2px 0', fontSize: 13, color: palette.text }}>
    {label}: {value}
  </Text>
);

const FieldAttachment = ({ name, palette }: { name: string; palette: Palette }) => (
  <Text style={{ margin: '8px 0', fontSize: 14, color: palette.text }}>{`Bijlage: ${name}`}</Text>
);

const PageLink = ({ url, palette }: { url: string; palette: Palette }) => (
  <Text style={{ margin: '2px 0', fontSize: 13, color: palette.text }}>
    Pagina:{' '}
    <Link href={url} style={{ color: palette.accent }}>
      {url}
    </Link>
  </Text>
);

export const SiteFormMessageEmail = (props: SiteFormMessageEmailProps) => {
  const palette = paletteOf(props.style);
  const siteName = props.style?.name ?? props.organizationName;
  return (
    <Html lang="nl">
      <Head />
      <Preview>{`${props.formTitle} via ${siteName}`}</Preview>
      <Body
        style={{ backgroundColor: palette.background, margin: 0, fontFamily: 'Arial, sans-serif' }}
      >
        <Container style={{ maxWidth: 600, padding: '24px', backgroundColor: palette.background }}>
          <Logo url={props.style?.logoUrl} name={siteName} />
          <Text
            style={{ margin: '0 0 16px', fontSize: 22, fontWeight: 'bold', color: palette.accent }}
          >
            {props.formTitle}
          </Text>
          {props.fields.map((field, index) => (
            <FieldRow key={`${index}-${field.label}`} field={field} palette={palette} />
          ))}
          {props.attachmentName && (
            <FieldAttachment name={props.attachmentName} palette={palette} />
          )}
          <Section style={{ borderTop: `1px solid ${palette.accent}`, paddingTop: 12 }}>
            {props.visitorName && (
              <MetaLine label="Van" value={props.visitorName} palette={palette} />
            )}
            {props.replyTo && (
              <MetaLine label="Antwoord naar" value={props.replyTo} palette={palette} />
            )}
            {props.pageUrl && <PageLink url={props.pageUrl} palette={palette} />}
            <MetaLine label="Verzonden" value={formatSentAt(props.sentAt)} palette={palette} />
            <MetaLine label="Via" value={siteName} palette={palette} />
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

export default SiteFormMessageEmail;
