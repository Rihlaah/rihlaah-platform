import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import AddUpgradeHotelLine from '@/components/organizer/upgrade-hotel/AddUpgradeHotelLine';
import HotelInUseDialog from '@/components/organizer/upgrade-hotel/HotelInUseDialog';
import UpgradeHotelBlock from '@/components/organizer/upgrade-hotel/UpgradeHotelBlock';
import UpgradeHotelField from '@/components/organizer/upgrade-hotel/UpgradeHotelField';

import { intlWrapper } from '../../stubs/intl-wrapper';

const options = [{ value: 'The Address', label: 'The Address' }];

describe('UpgradeHotelBlock (card #801)', () => {
  it('asks only for the hotel and says whose dates it follows', async () => {
    const onChange = vi.fn();
    const wrapper = await intlWrapper('nl');
    render(
      <UpgradeHotelBlock
        standardName="VOCO"
        hotelName=""
        price={600}
        follows={{ from: '18 feb 16:00', until: '23 feb 12:00' }}
        missingRoomTypes={[]}
        edit={{ options, onHotelChange: onChange, onRemove: vi.fn() }}
      />,
      { wrapper },
    );

    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(screen.getByText(/600,00 p\.p\./)).toBeInTheDocument();
    expect(
      screen.getByText('Datums en tijden volgen VOCO: 18 feb 16:00 tot 23 feb 12:00.'),
    ).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Hotel' }), 'The Address');
    expect(onChange).toHaveBeenCalledWith('The Address');
    expect(screen.getByRole('button', { name: 'Verwijderen' })).toBeInTheDocument();
  });

  it('warns about room types the upgrade hotel lacks and offers no edits when read', async () => {
    const wrapper = await intlWrapper('nl');
    const { container } = render(
      <UpgradeHotelBlock
        standardName="VOCO"
        hotelName="The Address"
        missingRoomTypes={['4-persoons']}
      />,
      { wrapper },
    );

    expect(container).toHaveTextContent(
      'Let op: The Address heeft geen boekbare 4-persoonskamer, VOCO wel. Pelgrims met een 4-persoonskamer en een upgrade kunnen niet worden ingedeeld.',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });
});

describe('AddUpgradeHotelLine', () => {
  it('adds an upgrade hotel, and is locked on an archived trip', async () => {
    const onAdd = vi.fn();
    const wrapper = await intlWrapper('nl');
    const { rerender } = render(<AddUpgradeHotelLine onAdd={onAdd} />, { wrapper });

    await userEvent.click(screen.getByRole('button', { name: '+ Upgradehotel toevoegen' }));
    expect(onAdd).toHaveBeenCalled();

    rerender(<AddUpgradeHotelLine />);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});

describe('HotelInUseDialog', () => {
  it('explains what refers to the hotel', async () => {
    const onClose = vi.fn();
    const wrapper = await intlWrapper('nl');
    render(
      <HotelInUseDialog
        references={{
          hotelName: 'The Address',
          standardName: 'VOCO',
          upgradeNames: ['The Address'],
          extraNames: ['Hotel-upgrade The Address'],
          bookingNumbers: ['BK-1', 'BK-2'],
        }}
        onClose={onClose}
      />,
      { wrapper },
    );

    expect(screen.getByText('The Address kan niet worden verwijderd')).toBeInTheDocument();
    expect(screen.getByText('2 boekingen met deze upgrade (BK-1, BK-2)')).toBeInTheDocument();
    expect(screen.getByText(/VOCO kan niet weg zolang The Address eraan hangt\./)).toBeVisible();

    // Card #793: the dialog only informs, so closing it is the one thing to do.
    expect(screen.queryByRole('button', { name: 'Bekijk boekingen' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('Sluiten'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('UpgradeHotelField', () => {
  const hotels = [{ id: 'address', hotel_name: 'The Address', city: 'Mekka' }];

  it('is required on a Hotel-upgrade extra of a trip', async () => {
    const onChange = vi.fn();
    const wrapper = await intlWrapper('nl');
    render(
      <UpgradeHotelField
        extra={{ category: 'hotel_upgrade' }}
        hotels={hotels}
        onChange={onChange}
      />,
      { wrapper },
    );

    expect(screen.getByText('* verplicht')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox'), 'The Address (Mekka)');
    expect(onChange).toHaveBeenCalledWith('address');
  });

  it('shows a dash for another category', async () => {
    const wrapper = await intlWrapper('nl');
    render(<UpgradeHotelField extra={{ category: 'dinner' }} hotels={hotels} />, { wrapper });

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('reads the linked hotel, or says a template is not bookable', async () => {
    const wrapper = await intlWrapper('nl');
    const { rerender } = render(
      <UpgradeHotelField
        extra={{ category: 'hotel_upgrade', trip_accommodation_id: 'address' }}
        hotels={hotels}
      />,
      { wrapper },
    );
    expect(screen.getByText('The Address (Mekka)')).toBeInTheDocument();

    rerender(<UpgradeHotelField extra={{ category: 'hotel_upgrade' }} hotels={hotels} />);
    expect(screen.getByText('Niet boekbaar')).toBeInTheDocument();
  });
});
