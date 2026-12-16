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
  it('a flight keeps the airport clock on a device in Riyadh and names the offset', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<ActivityTime {...flight} />, { wrapper });
    expect(screen.getByTestId('airport-time-value')).toHaveTextContent('15:40');
    expect(screen.getByTestId('airport-time-line')).toHaveTextContent('Tijd ter plaatse (GMT+1)');
  });

  it('a flight on a device in the same zone has no line', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<ActivityTime {...flight} />, { wrapper });
    expect(screen.getByTestId('airport-time-value')).toHaveTextContent('15:40');
    expect(screen.queryByTestId('airport-time-line')).not.toBeInTheDocument();
  });

  it('another activity still shows the device clock', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<ActivityTime {...flight} activityType="Actie" />, { wrapper });
    expect(screen.getByTestId('place-time')).toHaveTextContent(/^17:40$/);
  });
});
