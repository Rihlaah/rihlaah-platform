import { render } from '@react-email/render';

import { emailLanguageFor } from '@/lib/email/email-language';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { ReactElement } from 'react';

// Card #703: helpers for the en and ar render tests of the e-mail templates.

export const TEST_BRANDING: EmailBranding = {
  logoUrl: '',
  headerBackgroundColor: '#123456',
  buttonColor: '#654321',
  companyName: 'Reizen Al Noor',
  companyEmail: 'info@alnoor.test',
  companyPhone: '+31201234567',
};

export const ARABIC_INDIC_DIGITS = /[٠-٩]/;

/** The mail as HTML. */
export function renderMail(element: ReactElement): Promise<string> {
  return render(element);
}

/** What a reader sees: tags and React markers removed, whitespace collapsed. */
export function visibleText(html: string): string {
  return html
    .replace(/<head>[\s\S]*?<\/head>/, '')
    .replace(/<div style="display:none[\s\S]*?<\/div><\/div>/, '')
    .replace(/<!--.*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** The values the mail kept left-to-right (`<span dir="ltr" ...>value</span>`). */
export function leftToRightValues(html: string): string[] {
  return [...html.matchAll(/<span[^>]*dir="ltr"[^>]*>([^<]*)<\/span>/g)].map((match) => match[1]);
}

export async function languageFor(locale: 'nl' | 'en' | 'ar') {
  return emailLanguageFor(locale);
}
