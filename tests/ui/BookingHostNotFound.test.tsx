import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import BookIndexPage from '@/app/(public)/book/page';

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({}) }));
// The registry imports every custom template page (browser Supabase client,
// next/font); the neutral 404 never renders one (card #558).
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomNotFoundTemplate: () => null,
}));

// The booking hosts rewrite every unknown path onto /book, so this is the page
// a visitor lands on at book.rihlaah.com itself. It used to be a redirect that
// exposed the app host, so the link out has to point at the marketing site.
describe('booking-host 404 page', () => {
  it('explains that the page does not exist', () => {
    render(<BookIndexPage />);

    expect(screen.getByRole('heading', { name: 'Pagina niet gevonden.' })).toBeInTheDocument();
  });

  it('offers a way out to the Rihlaah website', () => {
    render(<BookIndexPage />);

    expect(screen.getByRole('link', { name: 'Ga naar website' })).toHaveAttribute(
      'href',
      'https://rihlaah.com',
    );
  });

  it('links nowhere near the app host', () => {
    const { container } = render(<BookIndexPage />);

    const targets = [...container.querySelectorAll('a')].map((link) => link.getAttribute('href'));
    expect(targets.some((href) => href?.includes('app.rihlaah.com'))).toBe(false);
  });
});

describe('booking page not-found (card #402)', () => {
  it('renders the same single-period copy as the host 404', async () => {
    const { default: BookingPageNotFound } =
      await import('@/app/(public)/book/[orgSlug]/[tripSlug]/not-found');
    render(await BookingPageNotFound());

    expect(screen.getByRole('heading', { name: 'Pagina niet gevonden.' })).toBeInTheDocument();
  });
});
