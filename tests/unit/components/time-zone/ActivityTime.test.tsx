import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import ActivityTime from '@/components/time-zone/ActivityTime';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

const flight = {
  date: '2026-12-14',
  time: '15:40:00',
  zone: 'Europe/Amsterdam',
  activityType: 'Vlucht',
};

describe('ActivityTime', () => {
  it('a flight keeps the airport clock and names the offset', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<ActivityTime {...flight} />, { wrapper });
    expect(screen.getByTestId('airport-time-value')).toHaveTextContent('15:40');
    expect(screen.getByTestId('airport-time-line')).toHaveTextContent('Tijd op locatie (GMT+1)');
  });

  it('a flight names the offset on a device in the same zone too', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<ActivityTime {...flight} />, { wrapper });
    expect(screen.getByTestId('airport-time-value')).toHaveTextContent('15:40');
    expect(screen.getByTestId('airport-time-line')).toBeInTheDocument();
  });

  it('another activity shows the clock of its place', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<ActivityTime {...flight} activityType="Actie" />, { wrapper });
    expect(screen.getByTestId('place-time-value')).toHaveTextContent(/^15:40$/);
    expect(screen.getByTestId('place-time-line')).toHaveTextContent('(tijd op locatie)');
  });
});
