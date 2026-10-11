import { render } from '@react-email/render';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AppDownloadBadges, resolveEmailAssetsBaseUrl } from '@/emails/AppDownloadBadges';

const ASSET_BASE_URL = 'https://xyz.supabase.co/storage/v1/object/public/email-assets';

describe('AppDownloadBadges', () => {
  it('links the iOS QR code and badge to the Rihlaah App Store listing', async () => {
    const html = await render(<AppDownloadBadges assetBaseUrl={ASSET_BASE_URL} />);

    expect(html).toContain('https://apps.apple.com/nl/app/rihlaah/id6812510459');
    expect(html).toContain(`${ASSET_BASE_URL}/badges/app-store-qr.png`);
    expect(html).toContain(`${ASSET_BASE_URL}/badges/app-store-badge.png`);
    expect(html).toContain('QR-code App Store');
    expect(html).toContain('Download on the App Store');
  });

  it('links the Android QR code and badge to the Rihlaah Google Play listing', async () => {
    const html = await render(<AppDownloadBadges assetBaseUrl={ASSET_BASE_URL} />);

    expect(html).toContain('https://play.google.com/store/apps/details?id=com.rihlaah.app');
    expect(html).toContain(`${ASSET_BASE_URL}/badges/google-play-qr.png`);
    expect(html).toContain(`${ASSET_BASE_URL}/badges/google-play-badge.png`);
    expect(html).toContain('QR-code Google Play');
    expect(html).toContain('Get it on Google Play');
  });

  it('never renders an inline <svg>, only hosted PNGs', async () => {
    const html = await render(<AppDownloadBadges assetBaseUrl={ASSET_BASE_URL} />);

    expect(html).not.toContain('<svg');
    expect(html).toContain('.png');
  });

  it('shows the scan hint above the store buttons', async () => {
    const html = await render(<AppDownloadBadges assetBaseUrl={ASSET_BASE_URL} />);

    expect(html).toContain('Scan de QR-code met je telefoon of klik op de knop.');
  });

  it('renders a text fallback with both store links for image-blocked clients', async () => {
    const html = await render(<AppDownloadBadges assetBaseUrl={ASSET_BASE_URL} />);

    expect(html).toContain('App Store');
    expect(html).toContain('Google Play');
  });

  it('uses a custom title when provided', async () => {
    const html = await render(
      <AppDownloadBadges assetBaseUrl={ASSET_BASE_URL} title="Haal de app vóór je reis" />,
    );

    expect(html).toContain('Haal de app vóór je reis');
  });
});

describe('resolveEmailAssetsBaseUrl', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.EMAIL_ASSETS_BASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('strips a trailing slash from the override URL', () => {
    process.env.EMAIL_ASSETS_BASE_URL =
      'https://api.rihlaah.com/storage/v1/object/public/email-assets/';

    expect(resolveEmailAssetsBaseUrl()).toBe(
      'https://api.rihlaah.com/storage/v1/object/public/email-assets',
    );
  });

  it('falls back to the Supabase project URL when no override is set', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://xyz.supabase.co';

    expect(resolveEmailAssetsBaseUrl()).toBe(
      'https://xyz.supabase.co/storage/v1/object/public/email-assets',
    );
  });
});
