import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import PlaceTime from '@/components/time-zone/PlaceTime';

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

describe('PlaceTime', () => {
  it('Riyadh viewer: the time of a Riyadh activity is unchanged, no badge', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />, { wrapper });
    expect(screen.getByTestId('place-time')).toHaveTextContent(/^14:15$/);
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });

  it('Amsterdam viewer: the Amsterdam clock, no second line', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />, { wrapper });
    expect(screen.getByTestId('place-time')).toHaveTextContent(/^12:15$/);
  });

  it('Amsterdam viewer of a Mecca 01:30 activity: 23:30', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="01:30" zone="Asia/Riyadh" />, { wrapper });
    expect(screen.getByTestId('place-time')).toHaveTextContent(/^23:30$/);
  });

  it('zone null (old data): the stored time', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15:00" zone={null} />, { wrapper });
    expect(screen.getByTestId('place-time')).toHaveTextContent(/^14:15$/);
  });

  it('shows the deadline on the device clock, without a local-time remark', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" deadlineTime="13:00" />, {
      wrapper,
    });
    expect(screen.getByTestId('place-time-deadline')).toHaveTextContent(/^Deadline 11:00$/);
  });

  it('server render shows Amsterdam time (no hydration mismatch)', () => {
    process.env.TZ = 'Asia/Riyadh';
    const html = renderToString(
      createElement(wrapper, null, <PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />),
    );
    expect(html).toContain('12:15');
    expect(html).not.toContain('GMT');
    expect(html).not.toContain('lokale tijd');
  });
});
