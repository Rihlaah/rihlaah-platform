import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import HajjRegistrationsTable from '@/components/hajj/dashboard/HajjRegistrationsTable';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const ORIGINAL_TZ = process.env.TZ;

const ROW: HajjRegistrationListRow = {
  id: 'r-1',
  registrationNumber: 'HJ-0001',
  name: 'Jan Jansen',
  email: 'jan@example.com',
  phone: '0612345678',
  companionCount: 2,
  hasPhoto: true,
  hasPassportCopy: false,
  createdAt: '2026-12-01T10:00:00Z',
};

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('HajjRegistrationsTable registration moment (card #681)', () => {
  it('shows the moment of each registration in the viewer zone without a zone label', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<HajjRegistrationsTable rows={[ROW]} />, { wrapper });

    const row = screen.getByText('HJ-0001').closest('tr') as HTMLElement;
    expect(within(row).getByText(/01-12-2026 13:00/)).toBeInTheDocument();
    expect(within(row).queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });
});
