import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import StayRoomCards from '@/components/organizer/upgrade-hotel/StayRoomCards';

import { intlWrapper } from '../../stubs/intl-wrapper';

const medina = { id: 'med', city: 'Medina', hotel_name: 'Anwar' };
const voco = { id: 'voco', city: 'Mekka', hotel_name: 'VOCO' };
const address = { id: 'addr', city: 'Mekka', hotel_name: 'The Address', upgrade_of_id: 'voco' };

const statuses: Record<string, { hasRoomTypes: boolean; hasAssignments: boolean }> = {
  voco: { hasRoomTypes: true, hasAssignments: true },
  addr: { hasRoomTypes: false, hasAssignments: false },
};

async function renderCards(onView = vi.fn()) {
  const wrapper = await intlWrapper('nl');
  render(
    <StayRoomCards
      accommodations={[medina, voco, address]}
      statusOf={(id) => statuses[id] ?? { hasRoomTypes: false, hasAssignments: false }}
      onView={onView}
      renderHotel={(hotel) => (
        <div key={hotel.id} data-testid="one-hotel">
          {hotel.hotel_name}
        </div>
      )}
    />,
    { wrapper },
  );
}

describe('the room cards of a trip with an upgrade hotel', () => {
  it('shows one card for a city with two hotels, each with its badge and status', async () => {
    await renderCards();

    expect(screen.getAllByRole('heading', { name: 'Mekka' })).toHaveLength(1);
    const standard = screen.getByRole('group', { name: 'VOCO' });
    expect(standard).toHaveTextContent('Standaard');
    expect(standard).toHaveTextContent('KamerbeschikbaarheidIngevoerdKamerindelingIngevoerd');
    const upgrade = screen.getByRole('group', { name: 'The Address' });
    expect(upgrade).toHaveTextContent('Upgrade');
    expect(upgrade).toHaveTextContent(
      'KamerbeschikbaarheidNiet ingevoerdKamerindelingNiet ingevoerd',
    );
  });

  it('lets the two hotels stack when the card is too narrow for both (card #795)', async () => {
    await renderCards();

    const standard = screen.getByRole('group', { name: 'VOCO' });
    const upgrade = screen.getByRole('group', { name: 'The Address' });
    const columns = standard.parentElement;
    expect(columns).toBe(upgrade.parentElement);
    expect(columns).not.toHaveClass('grid-cols-2');
    expect(columns?.className).toContain('repeat(auto-fit,minmax(min(100%,max(13rem,');
    expect(columns).toHaveClass('gap-x-4', 'gap-y-8');
    expect(standard).toHaveClass('min-w-0', 'break-words');
    expect(upgrade).toHaveClass('min-w-0', 'break-words');
  });

  it('opens the page of the stay with its one button', async () => {
    const onView = vi.fn();
    await renderCards(onView);

    await userEvent.click(screen.getByRole('button', { name: 'Bekijken' }));

    expect(onView).toHaveBeenCalledWith('voco');
  });

  it('leaves the card of a city with one hotel to the page', async () => {
    await renderCards();

    expect(screen.getAllByTestId('one-hotel')).toHaveLength(1);
    expect(screen.getByTestId('one-hotel')).toHaveTextContent('Anwar');
  });
});
