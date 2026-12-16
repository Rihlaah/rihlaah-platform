import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import LocalDateTime from '@/components/time-zone/LocalDateTime';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;
const MOMENT = '2026-12-13T13:32:00Z';

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('LocalDateTime', () => {
  it.each([
    ['Asia/Riyadh', '13-12-2026 16:32'],
    ['Europe/Amsterdam', '13-12-2026 14:32'],
    ['America/Los_Angeles', '13-12-2026 05:32'],
  ])('shows the moment in the browser zone %s without a zone label', (zone, text) => {
    process.env.TZ = zone;
    render(<LocalDateTime value={MOMENT} />, { wrapper });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByTestId('local-date-time')).toHaveTextContent(new RegExp(`^${text}$`));
    expect(screen.queryByTestId('time-zone-badge')).not.toBeInTheDocument();
  });

  it('renders the Amsterdam text on the server, so hydration never mismatches', () => {
    process.env.TZ = 'Asia/Riyadh';
    const html = renderToString(createElement(wrapper, null, <LocalDateTime value={MOMENT} />));
    expect(html).toContain('13-12-2026 14:32');
    expect(html).not.toContain('GMT');
    expect(html).not.toContain('16:32');
  });

  it('shows only the day for the date format', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<LocalDateTime value="2026-12-13T23:30:00Z" format="date" />, { wrapper });
    expect(screen.getByText('14-12-2026')).toBeInTheDocument();
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });

  it('shows only the clock time for the time format', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<LocalDateTime value="2026-12-13T23:30:00Z" format="time" />, { wrapper });
    expect(screen.getByText('02:30')).toBeInTheDocument();
    expect(screen.queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });

  it('shows the fallback for an empty value', () => {
    render(<LocalDateTime value={null} fallback="Geen" />, { wrapper });
    expect(screen.getByText('Geen')).toBeInTheDocument();
  });

  it('shows nothing for an empty value without a fallback', () => {
    const { container } = render(<LocalDateTime value={undefined} />, { wrapper });
    expect(container).toBeEmptyDOMElement();
  });
});
