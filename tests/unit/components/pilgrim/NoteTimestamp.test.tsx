import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import NoteTimestamp from '@/components/pilgrim/NoteTimestamp';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;
// 4 dec 22:30 UTC: 4 dec 23:30 in Amsterdam, but 5 dec 01:30 in Riyadh.
const NOTE_MOMENT = '2026-12-04T22:30:00Z';

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('NoteTimestamp (card #681, bug 8)', () => {
  it('shows the date and the time of a note in the same zone: the viewer zone', () => {
    process.env.TZ = 'Asia/Riyadh';
    const { container } = render(<NoteTimestamp createdAt={NOTE_MOMENT} />, { wrapper });

    // The old text was "04-12-2026, 01:30": the Amsterdam day with the Riyadh time.
    expect(container).toHaveTextContent('05-12-2026 01:30');
    expect(container).not.toHaveTextContent('04-12-2026');
    expect(screen.getByLabelText('tijdzone GMT+3')).toBeInTheDocument();
  });

  it('shows the Amsterdam moment to a viewer in Amsterdam', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const { container } = render(<NoteTimestamp createdAt={NOTE_MOMENT} />, { wrapper });

    expect(container).toHaveTextContent('04-12-2026 23:30');
    expect(screen.getByLabelText('tijdzone GMT+1')).toBeInTheDocument();
  });
});
