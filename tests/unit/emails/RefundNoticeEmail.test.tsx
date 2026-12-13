import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { RefundNoticeEmail } from '@/emails/RefundNoticeEmail';

import type { EmailBranding } from '@/emails/EmailLayout';

const branding: EmailBranding = {
  logoUrl: '',
  headerBackgroundColor: '#000000',
  buttonColor: '#FACC15',
  companyName: 'Test Reizen',
  companyEmail: 'info@example.test',
  companyPhone: '',
};

async function renderText(onlineAmount: number, cashAmount: number): Promise<string> {
  const html = await render(
    <RefundNoticeEmail
      customerName="Fatima Amrani"
      bookingNumber="RIH-2026-0009"
      onlineAmount={onlineAmount}
      cashAmount={cashAmount}
      branding={branding}
    />,
  );
  return html
    .replace(/<!-- -->/g, '')
    .replace(/&nbsp;/g, ' ')
    .normalize('NFKC')
    .replace(/\s+/g, ' ');
}

describe('RefundNoticeEmail', () => {
  it('B4: shows 150 online and 50 cash', async () => {
    const text = await renderText(150, 50);

    expect(text).toContain('De terugbetaling van <strong');
    expect(text).toContain('€ 150,00');
    expect(text).toContain('is in gang gezet. Het kan enkele werkdagen duren');
    expect(text).toContain('€ 50,00');
    expect(text).toContain('wordt contant/per overboeking terugbetaald door Test Reizen');
  });

  it('omits the cash sentence when only online is refunded', async () => {
    const text = await renderText(150, 0);

    expect(text).toContain('€ 150,00');
    expect(text).not.toContain('contant');
  });

  it('omits the online sentence when only cash is refunded', async () => {
    const text = await renderText(0, 50);

    expect(text).not.toContain('in gang gezet');
    expect(text).toContain('contant/per overboeking');
  });
});
