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
});
