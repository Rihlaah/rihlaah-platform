import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import FlightZoneField from '@/components/organizer/FlightZoneField';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

describe('FlightZoneField', () => {
  it('names the zone of the airport and offers no select when the airport has one', () => {
    render(
      <FlightZoneField
        end="arrival"
        airportZone="Asia/Riyadh"
        value="Asia/Riyadh"
        date="2026-12-05"
        onChange={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByTestId('flight-zone-from-airport')).toHaveTextContent(
      'Tijdzone aankomst: GMT+3 (van de luchthaven)',
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('lets the organiser pick the zone when the airport has none', async () => {
    const onChange = vi.fn();
    render(
      <FlightZoneField
        end="departure"
        airportZone={null}
        value=""
        date="2026-12-05"
        onChange={onChange}
      />,
      { wrapper },
    );

    expect(screen.getByText('Deze luchthaven heeft nog geen tijdzone.')).toBeInTheDocument();
    const select = screen.getByLabelText('Tijdzone vertrek');
    expect(select).toHaveValue('');
    await userEvent.selectOptions(select, 'Asia/Riyadh');

    expect(onChange).toHaveBeenCalledWith('Asia/Riyadh');
  });

  it('shows the zone that was chosen before when the airport has none', () => {
    render(
      <FlightZoneField
        end="arrival"
        airportZone={undefined}
        value="Europe/Istanbul"
        date="2026-12-05"
        onChange={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByLabelText('Tijdzone aankomst')).toHaveValue('Europe/Istanbul');
  });

  it('treats a zone the server would refuse as unknown', () => {
    render(
      <FlightZoneField
        end="departure"
        airportZone="Etc/GMT-3"
        value=""
        date="2026-12-05"
        onChange={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByLabelText('Tijdzone vertrek')).toBeInTheDocument();
  });
});
