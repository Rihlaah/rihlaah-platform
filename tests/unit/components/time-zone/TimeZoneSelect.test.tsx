import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import TimeZoneSelect from '@/components/time-zone/TimeZoneSelect';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;
const MEDINA_STAY = { zone: 'Asia/Riyadh', place: 'Medina' };

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

function optionTexts(): string[] {
  const select = screen.getByLabelText('Tijdzone', { selector: 'select' });
  return within(select)
    .getAllByRole('option')
    .map((option) => option.textContent ?? '');
}

describe('TimeZoneSelect', () => {
  it('lists every zone as GMT+X (Plaats) and marks the device zone', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<TimeZoneSelect value="Europe/Amsterdam" onChange={vi.fn()} date="2026-12-14" />, {
      wrapper,
    });
    const texts = optionTexts();
    expect(texts[0]).toBe('GMT+1 (Nederland) · lokale tijd');
    expect(texts).toContain('GMT+3 (Saudi-Arabië)');
    expect(texts).toContain('GMT-3 (Sao Paulo)');
    expect(texts.length).toBeGreaterThan(300);
  });

  it('labels the offsets for the date of the form (DST)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<TimeZoneSelect value="Europe/Amsterdam" onChange={vi.fn()} date="2026-07-01" />, {
      wrapper,
    });
    expect(optionTexts()[0]).toBe('GMT+2 (Nederland) · lokale tijd');
  });

  it('puts a device zone outside the curated list first', () => {
    process.env.TZ = 'Asia/Tokyo';
    render(<TimeZoneSelect value="Asia/Tokyo" onChange={vi.fn()} date="2026-12-14" />, { wrapper });
    expect(optionTexts()[0]).toBe('GMT+9 (Tokyo) · lokale tijd');
  });

  it('selects a zone outside the Netherlands and Saudi Arabia', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    const onChange = vi.fn();
    render(<TimeZoneSelect value="Europe/Amsterdam" onChange={onChange} date="2026-12-14" />, {
      wrapper,
    });
    await userEvent.selectOptions(
      screen.getByLabelText('Tijdzone', { selector: 'select' }),
      'Asia/Jakarta',
    );
    expect(onChange).toHaveBeenCalledWith('Asia/Jakarta');
  });

  it('searches by place and by GMT offset', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<TimeZoneSelect value="Europe/Amsterdam" onChange={vi.fn()} date="2026-12-14" />, {
      wrapper,
    });
    const search = screen.getByLabelText('Zoek tijdzone');

    await userEvent.type(search, 'saudi');
    expect(optionTexts()).toContain('GMT+3 (Saudi-Arabië)');
    expect(optionTexts()).not.toContain('GMT+9 (Tokyo)');

    await userEvent.clear(search);
    await userEvent.type(search, 'GMT+3');
    const found = optionTexts();
    expect(found).toContain('GMT+3 (Saudi-Arabië)');
    expect(found.every((text) => text.startsWith('GMT+3 ') || text.includes('Nederland'))).toBe(
      true,
    );
  });

  it('keeps the selected zone in the list while searching', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<TimeZoneSelect value="Europe/Amsterdam" onChange={vi.fn()} date="2026-12-14" />, {
      wrapper,
    });
    await userEvent.type(screen.getByLabelText('Zoek tijdzone'), 'saudi');
    expect(optionTexts()).toContain('GMT+1 (Nederland) · lokale tijd');
  });

  it('offers the stay zone when the group stays in another offset on that date', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    const onChange = vi.fn();
    render(
      <TimeZoneSelect
        value="Europe/Amsterdam"
        onChange={onChange}
        date="2026-12-14"
        stay={MEDINA_STAY}
      />,
      { wrapper },
    );
    expect(screen.getByText('Op 14 dec verblijft de groep in Medina (GMT+3).')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Gebruik GMT+3' }));
    expect(onChange).toHaveBeenCalledWith('Asia/Riyadh');
  });

  it('shows no hint when the selected zone already matches the stay', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(
      <TimeZoneSelect
        value="Asia/Riyadh"
        onChange={vi.fn()}
        date="2026-12-14"
        stay={MEDINA_STAY}
      />,
      { wrapper },
    );
    expect(screen.queryByRole('button', { name: /Gebruik GMT/ })).not.toBeInTheDocument();
  });
});

describe('TimeZoneSelect label and placeholder', () => {
  it('uses the given label and names the search box after it', () => {
    render(
      <TimeZoneSelect
        value="Asia/Riyadh"
        onChange={vi.fn()}
        date="2026-12-14"
        label="Tijdzone vertrek"
        id="flight-zone"
      />,
      { wrapper },
    );

    expect(screen.getByLabelText('Tijdzone vertrek')).toHaveValue('Asia/Riyadh');
    expect(screen.getByLabelText('Zoek tijdzone vertrek')).toBeInTheDocument();
  });

  it('lets a form restyle the label to match its neighbours', () => {
    render(
      <TimeZoneSelect
        value="Asia/Riyadh"
        onChange={vi.fn()}
        date="2026-12-14"
        labelClassName="text-lg font-bold"
      />,
      { wrapper },
    );

    const label = screen.getByText('Tijdzone', { selector: 'label' });

    expect(label).toHaveClass('text-lg', 'font-bold');
    expect(label).not.toHaveClass('text-sm');
  });

  it('shows the placeholder option while nothing is chosen', () => {
    render(
      <TimeZoneSelect value="" onChange={vi.fn()} date="2026-12-14" placeholder="Kies tijdzone" />,
      { wrapper },
    );

    expect(screen.getByRole('option', { name: 'Kies tijdzone' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tijdzone')).toHaveValue('');
  });

  it('has no placeholder option once a zone is chosen', () => {
    render(
      <TimeZoneSelect
        value="Asia/Riyadh"
        onChange={vi.fn()}
        date="2026-12-14"
        placeholder="Kies tijdzone"
      />,
      { wrapper },
    );

    expect(screen.queryByRole('option', { name: 'Kies tijdzone' })).not.toBeInTheDocument();
  });
});
