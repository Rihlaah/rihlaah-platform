import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import GenericHajjHero from '@/components/hajj/landing/GenericHajjHero';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

// Card #683: the generic skin's hero is the top of the default booking page: a white card with the
// season, and the booking cover picture next to it when the organization has one.
function viewWith(headerImageUrl: string | null): PublicHajjSeasonView {
  return {
    organization: { headerImageUrl, name: 'Testreizen' },
    season: { communityUrl: null, label: 'Hadj 2027' },
    registrationState: 'open',
    content: { heroIntro: 'Intro tekst', heroBody: 'Body tekst', heroTitle: 'Uw hadj' },
  } as unknown as PublicHajjSeasonView;
}

describe('GenericHajjHero', () => {
  it('shows the card with the title, the dates line, the texts and the register button', async () => {
    render(<GenericHajjHero view={viewWith(null)} eyebrow="HADJ 2027" title="Uw hadj" />, {
      wrapper: await intlWrapper('nl'),
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Uw hadj' })).toBeInTheDocument();
    expect(screen.getByText('HADJ 2027')).toBeInTheDocument();
    expect(screen.getByText('Intro tekst')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aanmelden' })).toBeInTheDocument();
  });

  it('shows the cover picture only when the organization has one', async () => {
    const { rerender } = render(
      <GenericHajjHero view={viewWith(null)} eyebrow="HADJ 2027" title="Uw hadj" />,
      { wrapper: await intlWrapper('nl') },
    );
    expect(screen.queryByRole('img', { name: 'Omslagfoto' })).not.toBeInTheDocument();
    rerender(
      <GenericHajjHero
        view={viewWith('https://example.test/cover.jpg')}
        eyebrow="HADJ 2027"
        title="Uw hadj"
      />,
    );
    expect(screen.getByRole('img', { name: 'Omslagfoto' })).toBeInTheDocument();
  });
});
