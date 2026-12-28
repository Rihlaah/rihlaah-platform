import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import BegeleidersPage from '@/app/dashboard/organisator/begeleiders/page';

// Card #703: the guides list in Dutch, English and Arabic. Names are data.

const GUIDE = {
  id: 'g-1',
  first_name: 'Yusuf',
  last_name: 'Aydin',
  email: 'yusuf@example.com',
  mobile: '+31612345678',
  profile_photo_url: null,
  group_id: null,
  activeGroupInfo: null,
};

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useGuides', () => ({
  useGuides: () => ({ data: [GUIDE], isPending: false, error: null }),
}));

describe('guides list', () => {
  it('keeps the Dutch copy', async () => {
    render(<BegeleidersPage />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByRole('heading', { name: 'Begeleiders' })).toBeInTheDocument();
    expect(screen.getByText('Niet gekoppeld aan een actieve reisgroep')).toBeInTheDocument();
  });

  it('speaks English', async () => {
    render(<BegeleidersPage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByRole('heading', { name: 'Guides' })).toBeInTheDocument();
    expect(screen.getByText('1 guide')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add new guide' })).toBeInTheDocument();
    expect(screen.getByText('Yusuf')).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    render(<BegeleidersPage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByRole('heading', { name: 'المرشدون' })).toBeInTheDocument();
    expect(screen.getByText('مرشد واحد')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إضافة مرشد جديد' })).toBeInTheDocument();
  });
});
