import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { emailLanguageFor } from '@/lib/email/email-language';
import EmailLayout, { type EmailBranding } from '@/emails/EmailLayout';

// Card #703: the shared e-mail frame follows the recipient's language: lang,
// right-to-left for Arabic, translated footer, contact details kept LTR.

const branding: EmailBranding = {
  logoUrl: 'https://cdn.rihlaah.com/org-logo.png',
  headerBackgroundColor: '#123456',
  buttonColor: '#654321',
  companyName: 'Test Reisbureau',
  companyEmail: 'info@test.nl',
  companyPhone: '+31612345678',
};

async function renderLayout(language?: Awaited<ReturnType<typeof emailLanguageFor>>) {
  return render(
    <EmailLayout previewText="P" headerTitle="T" branding={branding} language={language}>
      <p>body</p>
    </EmailLayout>,
  );
}

describe('EmailLayout language', () => {
  it('stays Dutch without a language', async () => {
    const html = await renderLayout();

    expect(html).toContain('lang="nl"');
    expect(html).toContain('dir="ltr"');
    expect(html).toContain('Hulp nodig? We staan altijd voor u klaar!');
    expect(html.replace(/<[^>]+>/g, '')).toContain('Tel: +31612345678');
  });

  it('renders Arabic right-to-left with the phone kept left-to-right', async () => {
    const html = await renderLayout(await emailLanguageFor('ar'));

    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('هل تحتاج إلى مساعدة؟ نحن هنا دائما لخدمتك!');
    expect(html).toMatch(/<span[^>]*dir="ltr"[^>]*>\+31612345678<\/span>/);
    expect(html).toContain('Test Reisbureau');
  });

  it('renders English', async () => {
    const html = await renderLayout(await emailLanguageFor('en'));

    expect(html).toContain('lang="en"');
    expect(html).toContain('Need help? We are always here for you!');
  });

  it('puts dir="rtl" on the tables of an Arabic mail, not only on <html>', async () => {
    const html = await renderLayout(await emailLanguageFor('ar'));

    expect(html).toMatch(/<body dir="rtl"/);
    expect(html).toMatch(/<table[^>]*dir="rtl"[^>]*style="[^"]*max-width:600px/);
    expect((html.match(/<table[^>]*dir="rtl"/g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(html).toContain('direction:rtl');
    expect(html).not.toContain('text-align:left');
  });

  it('mirrors the padding next to the company name for Arabic', async () => {
    const arabic = await renderLayout(await emailLanguageFor('ar'));
    const dutch = await renderLayout();

    expect(arabic).toMatch(/padding-right:16px[^"]*"/);
    expect(arabic).not.toMatch(/padding-left:16px/);
    expect(dutch).toMatch(/padding-left:16px/);
  });

  it('uses system fonts that carry Arabic script and downloads none', async () => {
    const html = await renderLayout(await emailLanguageFor('ar'));

    expect(html).toContain('Tahoma');
    expect(html).toContain('Noto Sans Arabic');
    expect(html).not.toMatch(/<link[^>]*stylesheet|@font-face|@import/);
  });

  it('adds no direction attribute and no isolation spans to a left-to-right mail', async () => {
    for (const html of [await renderLayout(), await renderLayout(await emailLanguageFor('en'))]) {
      expect(html).not.toContain('dir="rtl"');
      expect(html).not.toContain('unicode-bidi');
    }
  });
});
