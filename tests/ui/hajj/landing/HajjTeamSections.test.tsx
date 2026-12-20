import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HajjGuidesSection from '@/components/hajj/landing/HajjGuidesSection';
import HajjReviewsSection from '@/components/hajj/landing/HajjReviewsSection';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjTeamGuide } from '@/lib/types/hajj';

// UC-PLAT-922: the guides and reviews the organisation wrote, on the default look.

const GUIDES: HajjTeamGuide[] = [
  {
    name: 'Yusuf Qa',
    role: 'Reisleider',
    text: 'Reist al tien jaar mee.',
    languages: 'Nederlands',
    photo: 'https://example.supabase.co/storage/v1/object/public/guides/yusuf.png',
  },
  { name: 'Amina Qa', role: 'Arts', text: '', languages: '', photo: null },
];
const REVIEWS = [{ quote: 'Alles was goed geregeld.', author: 'Fatima, hadj 2025' }];

function guideCards() {
  return within(screen.getByRole('list')).getAllByRole('listitem');
}

describe('HajjGuidesSection', () => {
  it('shows every guide in order, with the photo or a silhouette', async () => {
    render(<HajjGuidesSection guides={GUIDES} />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByRole('heading', { level: 2, name: 'Uw begeleiders' })).toBeInTheDocument();
    const [first, second] = guideCards();
    expect(within(first!).getByRole('heading', { name: 'Yusuf Qa' })).toBeInTheDocument();
    expect(within(first!).getByText('Reisleider')).toBeInTheDocument();
    expect(within(first!).getByText('Reist al tien jaar mee.')).toBeInTheDocument();
    expect(within(first!).getByText('Nederlands')).toBeInTheDocument();
    expect(within(first!).getByRole('img', { name: 'Foto van Yusuf Qa' })).toHaveAttribute(
      'src',
      GUIDES[0]!.photo,
    );
    expect(within(second!).getByRole('heading', { name: 'Amina Qa' })).toBeInTheDocument();
    expect(within(second!).getByText('Arts')).toBeInTheDocument();
    expect(within(second!).queryByRole('img')).not.toBeInTheDocument();
    expect(second!.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('leaves out an empty text and an empty languages line', async () => {
    render(<HajjGuidesSection guides={[GUIDES[1]!]} />, { wrapper: await intlWrapper('nl') });

    expect(screen.queryByText(/Spreekt/)).not.toBeInTheDocument();
    expect(guideCards()[0]!.querySelectorAll('p')).toHaveLength(1);
  });

  it('renders nothing without guides', async () => {
    const { container } = render(<HajjGuidesSection guides={[]} />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ['en', 'Your guides', 'Photo of Yusuf Qa', 'Speaks:'],
    ['ar', 'مرشدوك', 'صورة Yusuf Qa', 'يتحدث:'],
  ] as const)(
    '%s: translates the labels and lets the typed texts choose their own direction',
    async (locale, title, alt, speaks) => {
      render(<HajjGuidesSection guides={GUIDES} />, { wrapper: await intlWrapper(locale) });

      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
      expect(screen.getByRole('img', { name: alt })).toBeInTheDocument();
      expect(screen.getByText(speaks)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Yusuf Qa' })).toHaveAttribute('dir', 'auto');
      for (const text of ['Reisleider', 'Reist al tien jaar mee.', 'Nederlands']) {
        expect(screen.getByText(text)).toHaveAttribute('dir', 'auto');
      }
    },
  );
});

describe('HajjReviewsSection', () => {
  it('shows each review as a quote with its author', async () => {
    render(<HajjReviewsSection reviews={REVIEWS} />, { wrapper: await intlWrapper('nl') });

    expect(
      screen.getByRole('heading', { level: 2, name: 'Ervaringen van pelgrims' }),
    ).toBeInTheDocument();
    const quote = screen.getByText('Alles was goed geregeld.');
    expect(quote.closest('blockquote')).not.toBeNull();
    expect(quote).toHaveAttribute('dir', 'auto');
    expect(screen.getByText('Fatima, hadj 2025').closest('figcaption')).not.toBeNull();
  });

  it('renders nothing without reviews', async () => {
    const { container } = render(<HajjReviewsSection reviews={[]} />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    ['en', 'Experiences of pilgrims'],
    ['ar', 'تجارب الحجاج'],
  ] as const)('%s: translates the title', async (locale, title) => {
    render(<HajjReviewsSection reviews={REVIEWS} />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    expect(screen.getByText('Fatima, hadj 2025')).toHaveAttribute('dir', 'auto');
  });
});
