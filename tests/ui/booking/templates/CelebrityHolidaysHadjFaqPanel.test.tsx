import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { FaqPanel } from '@/components/booking/templates/CelebrityHolidaysHadjPanels';

/**
 * Trello #238: the FAQ tab mirrors the reference accordion -- every item
 * opens on its own, and a category filter appears only when items carry one.
 */
const faq = [
  { id: 'a', question: 'Hoe boek ik?', answer: 'Via de knop Boek nu.', category: 'Praktisch' },
  {
    id: 'b',
    question: 'Kan ik in termijnen betalen?',
    answer: 'Ja, met een aanbetaling.',
    category: 'Betalen',
  },
];

describe('CelebrityHolidaysHadj FaqPanel', () => {
  it('opens items independently of each other', async () => {
    const user = userEvent.setup();
    render(<FaqPanel faq={faq.map(({ category: _category, ...item }) => item)} />);

    expect(screen.getByRole('heading', { name: 'Veelgestelde vragen' })).toBeInTheDocument();
    expect(screen.queryByText('Via de knop Boek nu.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Alle' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Hoe boek ik?' }));
    await user.click(screen.getByRole('button', { name: 'Kan ik in termijnen betalen?' }));
    expect(screen.getByText('Via de knop Boek nu.')).toBeInTheDocument();
    expect(screen.getByText('Ja, met een aanbetaling.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hoe boek ik?' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('filters by category when the items carry one', async () => {
    const user = userEvent.setup();
    render(<FaqPanel faq={faq} />);

    expect(screen.getByRole('button', { name: 'Alle' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Betalen' }));
    expect(screen.queryByRole('button', { name: 'Hoe boek ik?' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Kan ik in termijnen betalen?' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Alle' }));
    expect(screen.getByRole('button', { name: 'Hoe boek ik?' })).toBeInTheDocument();
  });

  it('lists the categories alphabetically like the live site (card #757)', () => {
    const items = ['Reisplanning', 'Begeleiding', 'Praktisch', 'Betalen'].map(
      (category, index) => ({
        id: String(index),
        question: `Vraag ${index}`,
        category,
      }),
    );
    render(<FaqPanel faq={items} />);

    const labels = within(screen.getByRole('group', { name: 'Categorieën' }))
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(labels).toEqual(['Alle', 'Begeleiding', 'Betalen', 'Praktisch', 'Reisplanning']);
  });

  it('shows the empty state without items', () => {
    render(<FaqPanel />);
    expect(screen.getByText('Geen veelgestelde vragen beschikbaar.')).toBeInTheDocument();
  });
});
