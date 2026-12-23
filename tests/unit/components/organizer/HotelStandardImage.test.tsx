import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HotelStandardImage from '@/components/organizer/HotelStandardImage';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #787: accommodation images are managed centrally in the admin dashboard.
// The trip page shows the same standard image on every accommodation, read-only.

const ALT_TEXT: Record<EnabledLocale, string> = {
  nl: 'Afbeelding van de accommodatie',
  en: 'Accommodation image',
  ar: 'صورة مكان الإقامة',
};

async function renderImage(locale: EnabledLocale, imageUrl?: string | null) {
  render(<HotelStandardImage imageUrl={imageUrl} />, { wrapper: await intlWrapper(locale) });
}

describe('HotelStandardImage', () => {
  it('shows the standard hotel picture', async () => {
    await renderImage('nl');

    const image = screen.getByRole('img', { name: ALT_TEXT.nl });
    expect(decodeURIComponent(image.getAttribute('src') ?? '')).toContain(
      '/images/accommodation-default.jpg',
    );
  });

  it('shows the hotel image when there is one', async () => {
    await renderImage('nl', 'https://example.test/hotel.jpg');

    const image = screen.getByRole('img', { name: ALT_TEXT.nl });
    expect(decodeURIComponent(image.getAttribute('src') ?? '')).toContain(
      'https://example.test/hotel.jpg',
    );
  });

  // Card #792: every image gets the frame of the app's room card (104x80, centre crop).
  it.each([undefined, 'https://example.test/panorama.jpg'])(
    'shows the picture %s in the app format',
    async (imageUrl) => {
      await renderImage('nl', imageUrl);

      const image = screen.getByRole('img', { name: ALT_TEXT.nl });
      expect(image.getAttribute('width')).toBe('208');
      expect(image.getAttribute('height')).toBe('160');
      expect(image.classList).toContain('aspect-[13/10]');
      expect(image.classList).toContain('object-cover');
    },
  );

  it.each(['nl', 'en', 'ar'] as const)('describes the picture in %s', async (locale) => {
    await renderImage(locale);

    expect(screen.getByRole('img', { name: ALT_TEXT[locale] })).toBeTruthy();
  });

  it('offers no way to change the picture', async () => {
    await renderImage('en');

    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('input')).toBeNull();
  });
});
