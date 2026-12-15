import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import DatedPlaceTime from '@/components/time-zone/DatedPlaceTime';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function formatDateLabel(date: string): string {
  return date.split('-').reverse().join('-');
}

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('DatedPlaceTime', () => {
  it('shows the date and the time on the device clock, without a badge', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(
      <DatedPlaceTime
        date="2026-12-05"
        formatDateLabel={formatDateLabel}
        time="14:00:00"
        zone="Asia/Riyadh"
      />,
      { wrapper },
    );

    expect(screen.getByTestId('dated-place-time')).toHaveTextContent(/^05-12-2026\s+12:00$/);
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });

  it('moves the date with the time: 01:30 in Mecca is 23:30 the day before in Amsterdam', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(
      <DatedPlaceTime
        date="2026-12-05"
        formatDateLabel={formatDateLabel}
        time="01:30:00"
        zone="Asia/Riyadh"
      />,
      { wrapper },
    );

    expect(screen.getByTestId('dated-place-time')).toHaveTextContent(/^04-12-2026\s+23:30$/);
  });

  it('joins the date and the time with the given separator', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(
      <DatedPlaceTime
        date="2026-12-05"
        formatDateLabel={formatDateLabel}
        time="20:00"
        zone="Asia/Riyadh"
        separator=" - "
      />,
      { wrapper },
    );

    expect(screen.getByTestId('dated-place-time')).toHaveTextContent(/^05-12-2026 - 18:00/);
  });

  it('shows only the date when there is no time', () => {
    render(
      <DatedPlaceTime
        date="2026-12-05"
        formatDateLabel={formatDateLabel}
        time={null}
        zone="Asia/Riyadh"
      />,
      { wrapper },
    );

    const value = screen.getByTestId('dated-place-time');
    expect(value).toHaveTextContent('05-12-2026');
    expect(within(value).queryByTestId('place-time')).not.toBeInTheDocument();
  });

  it('shows the stored date and time for a stay or transfer without a zone (older backend)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(
      <DatedPlaceTime
        date="2026-12-05"
        formatDateLabel={formatDateLabel}
        time="14:00:00"
        zone={null}
      />,
      { wrapper },
    );

    expect(screen.getByTestId('dated-place-time')).toHaveTextContent('05-12-2026 14:00');
  });
});
