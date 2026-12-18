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
