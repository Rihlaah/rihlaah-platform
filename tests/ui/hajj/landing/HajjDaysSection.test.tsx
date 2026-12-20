import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HajjDaysSection from '@/components/hajj/landing/HajjDaysSection';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// UC-PLAT-922: the days the organisation wrote replace the six standard days on the default look.

const OWN_DAYS = [
  { place: 'Qa-Mina', text: 'Wij verblijven in tent 12.' },
  { place: 'Qa-Arafat', text: 'Wij vertrekken na fajr.' },
];

function dayCards() {
  return within(screen.getByRole('list')).getAllByRole('listitem');
}

describe('HajjDaysSection', () => {
  it('shows the six standard days without own days', async () => {
    render(<HajjDaysSection days={null} />, { wrapper: await intlWrapper('nl') });

    expect(dayCards()).toHaveLength(6);
    expect(screen.getByRole('heading', { name: 'Naar Mina' })).toBeInTheDocument();
    expect(screen.getByText(/Deze uitleg is algemeen/)).toBeInTheDocument();
  });

  it('shows the own days in their order, numbered from 8 Dhul-Hijjah', async () => {
    render(<HajjDaysSection days={OWN_DAYS} />, { wrapper: await intlWrapper('nl') });

    const cards = dayCards();
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText('Dag 1 · 8 Dhul-Hijjah')).toBeInTheDocument();
    expect(within(cards[0]!).getByRole('heading', { name: 'Qa-Mina' })).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Wij verblijven in tent 12.')).toBeInTheDocument();
    expect(within(cards[1]!).getByText('Dag 2 · 9 Dhul-Hijjah')).toBeInTheDocument();
    expect(within(cards[1]!).getByRole('heading', { name: 'Qa-Arafat' })).toBeInTheDocument();
  });

  it('drops the standard intro and the general note for own days', async () => {
    render(<HajjDaysSection days={OWN_DAYS} />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByRole('heading', { name: 'De dagen van de hadj' })).toBeInTheDocument();
    expect(screen.queryByText(/De hadj duurt zes dagen/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Deze uitleg is algemeen/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Naar Mina' })).not.toBeInTheDocument();
  });

  it.each([
    ['en', 'The days of the hajj', 'Day 1 · 8 Dhul-Hijjah'],
    ['ar', 'أيام الحج', 'اليوم 1 · 8 ذو الحجة'],
  ] as const)(
    '%s: translates the labels and lets the typed texts choose their own direction',
    async (locale, title, label) => {
      render(<HajjDaysSection days={OWN_DAYS} />, { wrapper: await intlWrapper(locale) });

      expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Qa-Mina' })).toHaveAttribute('dir', 'auto');
      expect(screen.getByText('Wij verblijven in tent 12.')).toHaveAttribute('dir', 'auto');
    },
  );
});
