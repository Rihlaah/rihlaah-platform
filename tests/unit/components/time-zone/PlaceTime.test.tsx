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
  it('Riyadh viewer: the time of a Riyadh activity is local', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />, { wrapper });
    expect(screen.getByText('14:15')).toBeInTheDocument();
    expect(screen.getByLabelText(/tijdzone GMT\+3/)).toHaveTextContent('GMT+3 · lokale tijd');
    expect(screen.queryByTestId('place-time-local')).not.toBeInTheDocument();
  });

  it('Amsterdam viewer: second muted line with the local time', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />, { wrapper });
    expect(screen.getByLabelText('tijdzone GMT+3')).toHaveTextContent(/^GMT\+3$/);
    expect(screen.getByTestId('place-time-local')).toHaveTextContent('= 12:15 lokale tijd (GMT+1)');
  });

  it('shows the viewer day when it differs from the event day', () => {
    process.env.TZ = 'America/New_York';
    render(<PlaceTime date="2026-12-14" time="01:15" zone="Asia/Riyadh" />, { wrapper });
    expect(screen.getByTestId('place-time-local')).toHaveTextContent(
      '= 17:15 lokale tijd (GMT-5), zo 13 dec',
    );
  });

  it('zone null (old data): the time as today, no badge', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15:00" zone={null} />, { wrapper });
    expect(screen.getByText('14:15')).toBeInTheDocument();
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('place-time-local')).not.toBeInTheDocument();
  });

  it('shows the deadline in the same zone', () => {
    process.env.TZ = 'Europe/Amsterdam';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" deadlineTime="13:00" />, {
      wrapper,
    });
    expect(screen.getByTestId('place-time-deadline')).toHaveTextContent(
      'Deadline 13:00 (= 11:00 lokale tijd)',
    );
  });

  it('deadline of a local activity has no extra local time', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" deadlineTime="13:00" />, {
      wrapper,
    });
    expect(screen.getByTestId('place-time-deadline')).toHaveTextContent(/^Deadline 13:00$/);
  });

  it('server render does not claim a local time (no hydration mismatch)', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const html = renderToString(
      createElement(wrapper, null, <PlaceTime date="2026-12-14" time="14:15" zone="Asia/Riyadh" />),
    );
    expect(html).toContain('GMT+3');
    expect(html).not.toContain('lokale tijd');
  });
});
