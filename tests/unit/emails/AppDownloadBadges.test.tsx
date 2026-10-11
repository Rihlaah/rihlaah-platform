import { render } from '@react-email/render';
import { describe, expect, it } from 'vitest';

import { AppDownloadBadges } from '@/emails/AppDownloadBadges';

const SITE_URL = 'https://app.rihlaah.com';

describe('AppDownloadBadges', () => {
  it('links the iOS badge to the Rihlaah App Store listing', async () => {
    const html = await render(<AppDownloadBadges siteUrl={SITE_URL} />);

    expect(html).toContain('https://apps.apple.com/nl/app/rihlaah/id6812510459');
    expect(html).toContain(`${SITE_URL}/badges/app-store-badge.png`);
    expect(html).toContain('Download on the App Store');
  });

  it('links the Android badge to the Rihlaah Google Play listing', async () => {
    const html = await render(<AppDownloadBadges siteUrl={SITE_URL} />);

    expect(html).toContain('https://play.google.com/store/apps/details?id=com.rihlaah.app');
    expect(html).toContain(`${SITE_URL}/badges/google-play-badge.png`);
    expect(html).toContain('Get it on Google Play');
  });

  it('never renders an inline <svg>, only hosted PNGs', async () => {
    const html = await render(<AppDownloadBadges siteUrl={SITE_URL} />);

    expect(html).not.toContain('<svg');
    expect(html).toContain('.png');
  });

  it('renders a text fallback with both store links for image-blocked clients', async () => {
    const html = await render(<AppDownloadBadges siteUrl={SITE_URL} />);

    expect(html).toContain('App Store');
    expect(html).toContain('Google Play');
  });

  it('uses a custom title when provided', async () => {
    const html = await render(
      <AppDownloadBadges siteUrl={SITE_URL} title="Haal de app vóór je reis" />,
    );

    expect(html).toContain('Haal de app vóór je reis');
  });
});
