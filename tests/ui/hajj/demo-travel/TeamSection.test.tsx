import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TeamSection } from '@/components/hajj/demo-travel/HajjSections';

// The season form promises the guides and the reviews of "Begeleiders en ervaringen" on every look;
// on the Demo Travel look the reviews also show when the season has no guides.

const GUIDE = { name: 'Yusuf Qa', role: 'Reisleider', text: '', languages: '', photo: null };
const REVIEW = { quote: 'Alles was goed geregeld.', author: 'Fatima, hadj 2025' };

describe('Demo Travel TeamSection', () => {
  it('shows the reviews under their own title when there are no guides', () => {
    render(<TeamSection team={{ guides: [], reviews: [REVIEW] }} />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Ervaringen van pelgrims' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Uw begeleiders' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByText('Alles was goed geregeld.')).toBeInTheDocument();
    expect(screen.getByText('Fatima, hadj 2025')).toBeInTheDocument();
  });

  it('renders nothing without guides and reviews', () => {
    const { container } = render(<TeamSection team={{ guides: [], reviews: [] }} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('leaves out the languages line when no languages were given', () => {
    render(<TeamSection team={{ guides: [GUIDE], reviews: [] }} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Uw begeleiders' })).toBeInTheDocument();
    expect(screen.queryByText(/Spreekt/)).not.toBeInTheDocument();
  });

  it('shows the languages when given', () => {
    render(<TeamSection team={{ guides: [{ ...GUIDE, languages: 'Nederlands' }], reviews: [] }} />);

    expect(screen.getByText('Spreekt: Nederlands')).toBeInTheDocument();
  });
});
