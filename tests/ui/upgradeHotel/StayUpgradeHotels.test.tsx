import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import StayUpgradeHotels from '@/components/organizer/upgrade-hotel/StayUpgradeHotels';

import { intlWrapper } from '../../stubs/intl-wrapper';

vi.mock('@/hooks/useDeviceTimeZone', () => ({ useDeviceTimeZone: () => 'Europe/Amsterdam' }));

const voco = {
  id: 'voco',
  city: 'Mekka',
  hotel_name: 'VOCO',
  check_in_date: '2027-02-18',
  check_in_time: '16:00:00',
  check_out_date: '2027-02-23',
  check_out_time: '12:00:00',
};
const address = { id: 'address', city: 'Mekka', hotel_name: 'The Address', upgrade_of_id: 'voco' };
const master = {
  cities: [{ id: 'c1', name: 'Mekka' }] as never,
  accommodations: [
    { id: 'h1', city_id: 'c1', name: 'VOCO' },
    { id: 'h2', city_id: 'c1', name: 'The Address' },
  ] as never,
};
const roomTypes = {
  voco: [{ room_type: '4-persoons', is_bookable: true }],
  address: [],
};

describe('the upgrade hotel within a city (card #801)', () => {
  it('adds a row under the standard hotel that offers the other hotels of the city', async () => {
    const onChange = vi.fn();
    const wrapper = await intlWrapper('nl');
    render(<StayUpgradeHotels standard={voco} rows={[voco]} {...master} onChange={onChange} />, {
      wrapper,
    });

    await userEvent.click(screen.getByRole('button', { name: '+ Upgradehotel toevoegen' }));

    const [rows] = onChange.mock.calls[0];
    expect(rows[1]).toMatchObject({ upgrade_of_id: 'voco', hotel_name: '', city: 'Mekka' });
    expect(rows[1].id).toMatch(/^new-/);
  });

  it('shows dates, warning and removes a saved upgrade hotel', async () => {
    const onChange = vi.fn();
    const wrapper = await intlWrapper('nl');
    const { container } = render(
      <StayUpgradeHotels
        standard={voco}
        rows={[voco, address]}
        {...master}
        roomTypes={roomTypes}
        onChange={onChange}
      />,
      { wrapper },
    );

    expect(container).toHaveTextContent(
      'Datums en tijden volgen VOCO: 18-02-2027 16:00 tot 23-02-2027 12:00.',
    );
    expect(container).toHaveTextContent('The Address heeft geen boekbare 4-persoonskamer');
    expect(screen.queryByRole('option', { name: 'VOCO' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Upgradehotel toevoegen' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Verwijderen' }));
    expect(onChange).toHaveBeenCalledWith([voco], 'address');
  });

  it('shows the times on the clock the card of the standard hotel uses', async () => {
    const riyadh = {
      ...voco,
      time_zone: 'Asia/Riyadh',
      check_in_time: '22:00:00',
      check_out_time: '03:00:00',
    };
    const wrapper = await intlWrapper('nl');
    const { container } = render(
      <StayUpgradeHotels standard={riyadh} rows={[riyadh, address]} {...master} />,
      { wrapper },
    );

    expect(container).toHaveTextContent(
      'Datums en tijden volgen VOCO: 18-02-2027 22:00 tot 23-02-2027 03:00.(tijd op locatie)',
    );
  });

  it('keeps the times of the input fields while the stay is edited', async () => {
    const riyadh = { ...voco, time_zone: 'Asia/Riyadh' };
    const wrapper = await intlWrapper('nl');
    const { container } = render(
      <StayUpgradeHotels
        standard={riyadh}
        rows={[riyadh, address]}
        {...master}
        onChange={vi.fn()}
      />,
      { wrapper },
    );

    expect(container).toHaveTextContent('18-02-2027 16:00 tot 23-02-2027 12:00.');
  });

  it('shows nothing to add on a trip that is only read', async () => {
    const wrapper = await intlWrapper('nl');
    const { container } = render(<StayUpgradeHotels standard={voco} rows={[voco]} {...master} />, {
      wrapper,
    });

    expect(container).toBeEmptyDOMElement();
  });
});
