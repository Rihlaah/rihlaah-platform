import { describe, expect, it } from 'vitest';

import { siteMessageSchema } from '@/lib/validations/sites-v1.schema';

// Card #757: the body of POST /api/sites/v1/messages.

const TITLE_LIMIT = 120;
const LABEL_LIMIT = 100;
const VALUE_LIMIT = 5000;
const FIELDS_LIMIT = 30;
const URL_LIMIT = 500;
const STYLE_NAME_LIMIT = 80;

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    form: 'contact',
    form_title: 'Contactformulier',
    fields: [{ label: 'Voornaam', value: 'Jan' }],
    ...overrides,
  };
}

describe('siteMessageSchema', () => {
  it('accepts the minimal body', () => {
    expect(siteMessageSchema.safeParse(validBody()).success).toBe(true);
  });

  it('accepts every optional part', () => {
    const body = validBody({
      page_url: 'https://www.example.nl/contact/',
      reply_to: 'visitor@example.com',
      visitor_name: 'Jan Jansen',
      style: {
        name: 'Celebrity Hajj',
        logo_url: 'https://www.example.nl/logo.png',
        colors: { background: '#000000', accent: '#C5A46D', text: '#1f2937' },
      },
    });

    expect(siteMessageSchema.safeParse(body).success).toBe(true);
  });

  it('accepts an empty field value', () => {
    const body = validBody({ fields: [{ label: 'Opmerking', value: '' }] });

    expect(siteMessageSchema.safeParse(body).success).toBe(true);
  });

  it.each([
    ['an unknown form', { form: 'newsletter' }],
    ['an empty title', { form_title: '' }],
    ['a title that is too long', { form_title: 'a'.repeat(TITLE_LIMIT + 1) }],
    ['no fields', { fields: [] }],
    [
      'too many fields',
      { fields: Array.from({ length: FIELDS_LIMIT + 1 }, () => ({ label: 'a', value: 'b' })) },
    ],
    ['an empty label', { fields: [{ label: '', value: 'x' }] }],
    ['a label that is too long', { fields: [{ label: 'a'.repeat(LABEL_LIMIT + 1), value: 'x' }] }],
    ['a value that is too long', { fields: [{ label: 'a', value: 'x'.repeat(VALUE_LIMIT + 1) }] }],
    ['an http page url', { page_url: 'http://www.example.nl/' }],
    ['a page url that is too long', { page_url: `https://a.nl/${'a'.repeat(URL_LIMIT)}` }],
    ['an invalid reply-to', { reply_to: 'not-an-email' }],
    ['an organization id', { organization_id: 'abc' }],
    ['a field with an extra key', { fields: [{ label: 'a', value: 'b', html: '<b>' }] }],
    ['a style name that is too long', { style: { name: 'a'.repeat(STYLE_NAME_LIMIT + 1) } }],
    ['an http logo', { style: { name: 'X', logo_url: 'http://a.nl/logo.png' } }],
    ['a short colour', { style: { name: 'X', colors: { accent: '#fff' } } }],
    ['a colour that is no hex', { style: { name: 'X', colors: { text: 'red' } } }],
    ['an unknown style key', { style: { name: 'X', font: 'Comic Sans' } }],
  ])('refuses %s', (_label, overrides) => {
    expect(siteMessageSchema.safeParse(validBody(overrides)).success).toBe(false);
  });
});

// Addendum: one attachment (the CV of a vacancy form), at most 3 MB decoded.
const BYTES_PER_MEGABYTE = 1048576;
const MAX_ATTACHMENT_MEGABYTES = 3;
const MAX_ATTACHMENT_BYTES = MAX_ATTACHMENT_MEGABYTES * BYTES_PER_MEGABYTE;
const FILENAME_LIMIT = 120;
const PDF_HEX = '255044462d31';
const PNG_HEX = '89504e470d';
const PDF_CONTENT_TYPE = 'application/pdf';

const base64OfHex = (hex: string): string => Buffer.from(hex, 'hex').toString('base64');

function withAttachment(overrides: Record<string, unknown> = {}) {
  return validBody({
    attachments: [
      {
        filename: 'cv.pdf',
        content_type: PDF_CONTENT_TYPE,
        content_base64: base64OfHex(PDF_HEX),
        ...overrides,
      },
    ],
  });
}

describe('siteMessageSchema attachments', () => {
  it('accepts one attachment whose bytes match its content type', () => {
    expect(siteMessageSchema.safeParse(withAttachment()).success).toBe(true);
  });

  it('accepts an attachment of exactly 3 MB', () => {
    const content = Buffer.concat([
      Buffer.from(PDF_HEX, 'hex'),
      Buffer.alloc(MAX_ATTACHMENT_BYTES - PDF_HEX.length / 2),
    ]).toString('base64');

    expect(siteMessageSchema.safeParse(withAttachment({ content_base64: content })).success).toBe(
      true,
    );
  });

  it('refuses an attachment of more than 3 MB, on the content path', () => {
    const content = Buffer.concat([
      Buffer.from(PDF_HEX, 'hex'),
      Buffer.alloc(MAX_ATTACHMENT_BYTES),
    ]).toString('base64');

    const result = siteMessageSchema.safeParse(withAttachment({ content_base64: content }));

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      code: 'too_big',
      path: ['attachments', 0, 'content_base64'],
    });
  });

  it.each([
    ['bytes of another type', { content_base64: base64OfHex(PNG_HEX) }],
    ['an unknown content type', { content_type: 'text/html' }],
    ['text that is not base64', { content_base64: 'not base64!' }],
    ['an empty file', { content_base64: '' }],
    ['a filename with a path', { filename: '../cv.pdf' }],
    ['a filename with a backslash', { filename: 'a\\cv.pdf' }],
    ['a filename with a line break', { filename: 'cv\n.pdf' }],
    ['an empty filename', { filename: '' }],
    ['a filename that is too long', { filename: 'a'.repeat(FILENAME_LIMIT + 1) }],
    ['an extra key', { url: 'https://a.nl' }],
  ])('refuses %s', (_label, overrides) => {
    expect(siteMessageSchema.safeParse(withAttachment(overrides)).success).toBe(false);
  });

  it('refuses more than one attachment', () => {
    const [attachment] = withAttachment().attachments as unknown[];

    const body = validBody({ attachments: [attachment, attachment] });

    expect(siteMessageSchema.safeParse(body).success).toBe(false);
  });
});
