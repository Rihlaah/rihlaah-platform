import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import {
  SiteFormMessageEmail,
  type SiteFormMessageEmailProps,
} from '@/emails/SiteFormMessageEmail';

// Card #757: the mail a client site's form sends to its organization.

const BLACK = '#000000';
const GOLD = '#C5A46D';
const SLATE = '#1f2937';
const PLATFORM_DEFAULT_ACCENT = '#D4A574';
const SENT_AT = new Date('2026-12-18T11:30:00Z');

function baseProps(overrides: Partial<SiteFormMessageEmailProps> = {}): SiteFormMessageEmailProps {
  return {
    formTitle: 'Contactformulier',
    fields: [{ label: 'Voornaam', value: 'Jan' }],
    organizationName: 'Demo Travel',
    sentAt: SENT_AT,
    ...overrides,
  };
}

describe('SiteFormMessageEmail', () => {
  it('shows the title, the label and value rows and the organization name', async () => {
    const html = await render(<SiteFormMessageEmail {...baseProps()} />);

    expect(html).toContain('Contactformulier');
    expect(html).toContain('Voornaam');
    expect(html).toContain('Jan');
    expect(html).toContain('Demo Travel');
  });

  it('escapes markup in labels and values', async () => {
    const fields = [{ label: '<b>Label</b>', value: '<script>alert(1)</script>' }];

    const html = await render(<SiteFormMessageEmail {...baseProps({ fields })} />);

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;b&gt;Label&lt;/b&gt;');
  });

  it('keeps the line breaks of a value', async () => {
    const fields = [{ label: 'Bericht', value: 'Regel 1\nRegel 2\r\nRegel 3' }];

    const html = await render(<SiteFormMessageEmail {...baseProps({ fields })} />);

    expect(html).toMatch(/Regel 1<br\s*\/?>Regel 2<br\s*\/?>Regel 3/);
  });

  it('applies the colours of the style', async () => {
    const style = {
      name: 'Celebrity Hajj',
      colors: { background: BLACK, accent: GOLD, text: SLATE },
    };

    const html = await render(<SiteFormMessageEmail {...baseProps({ style })} />);

    expect(html.toLowerCase()).toContain(BLACK);
    expect(html.toLowerCase()).toContain(GOLD.toLowerCase());
    expect(html.toLowerCase()).toContain(SLATE);
    expect(html.toLowerCase()).not.toContain(PLATFORM_DEFAULT_ACCENT.toLowerCase());
    expect(html).toContain('Celebrity Hajj');
  });

  it('falls back to the platform look without a style', async () => {
    const html = await render(<SiteFormMessageEmail {...baseProps()} />);

    expect(html.toLowerCase()).toContain(PLATFORM_DEFAULT_ACCENT.toLowerCase());
  });

  it('shows the logo only for an https url', async () => {
    const secure = { name: 'X', logoUrl: 'https://site.nl/logo.png' };
    const insecure = { name: 'X', logoUrl: 'http://site.nl/logo.png' };

    const withLogo = await render(<SiteFormMessageEmail {...baseProps({ style: secure })} />);
    const withoutLogo = await render(<SiteFormMessageEmail {...baseProps({ style: insecure })} />);

    expect(withLogo).toContain('src="https://site.nl/logo.png"');
    expect(withoutLogo).not.toContain('logo.png');
  });

  it('shows the visitor, the reply-to address and the page url when given', async () => {
    const props = baseProps({
      visitorName: 'Jan Jansen',
      replyTo: 'jan@example.com',
      pageUrl: 'https://site.nl/contact/',
    });

    const html = await render(<SiteFormMessageEmail {...props} />);

    expect(html).toContain('Jan Jansen');
    expect(html).toContain('jan@example.com');
    expect(html).toContain('https://site.nl/contact/');
  });

  it('writes the sent time in Europe/Amsterdam', async () => {
    const html = await render(<SiteFormMessageEmail {...baseProps()} />);

    expect(html).toContain('12:30');
  });

  it('lists the attachment name under the fields, escaped', async () => {
    const html = await render(
      <SiteFormMessageEmail {...baseProps({ attachmentName: '<i>cv</i>.pdf' })} />,
    );

    expect(html).toContain('Bijlage: &lt;i&gt;cv&lt;/i&gt;.pdf');
  });

  it('shows no attachment line without a file', async () => {
    const html = await render(<SiteFormMessageEmail {...baseProps()} />);

    expect(html).not.toContain('Bijlage');
  });
});
