import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import MailLogSection from '@/components/pilgrim/MailLogSection';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;

const rpc = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/client', () => ({ supabase: { rpc } }));

beforeEach(() => {
  rpc.mockResolvedValue({
    data: [
      {
        id: 'mail-1',
        subject: 'Bevestiging van je boeking',
        // 14 dec 02:30 in Riyadh; 13 dec 15:30 in Los Angeles.
        created_at: '2026-12-13T23:30:00Z',
        booking_number: 'B-1',
      },
    ],
    error: null,
  });
});

afterEach(() => {
  rpc.mockReset();
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('MailLogSection moments', () => {
  it('shows the date and the time in the viewer zone, with the GMT badge on the time', async () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<MailLogSection email="pelgrim@example.com" organizationId="org-1" />, { wrapper });

    expect(await screen.findByText('Bevestiging van je boeking')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('14-12-2026')).toBeInTheDocument());
    expect(screen.getByText('02:30')).toBeInTheDocument();
    expect(screen.getByLabelText('tijdzone GMT+3')).toBeInTheDocument();
  });

  it('follows the zone of another viewer', async () => {
    process.env.TZ = 'America/Los_Angeles';
    render(<MailLogSection email="pelgrim@example.com" organizationId="org-1" />, { wrapper });

    await waitFor(() => expect(screen.getByText('13-12-2026')).toBeInTheDocument());
    expect(screen.getByText('15:30')).toBeInTheDocument();
    expect(screen.getByLabelText('tijdzone GMT-8')).toBeInTheDocument();
  });
});
