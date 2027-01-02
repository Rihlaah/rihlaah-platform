import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import MedewerkersPage from '@/app/dashboard/organisator/medewerkers/page';

// Card #703: the staff list in Dutch, English and Arabic. Names are data.
// Card #869: guides and staff pilgrims in one list.

const GUIDE = {
  id: 'g-1',
  first_name: 'Yusuf',
  last_name: 'Aydin',
  email: 'yusuf@example.com',
  mobile: '+31612345678',
  profile_photo_url: null,
  activeGroupInfo: null,
  staff_role: 'guide',
};
const STAFF_PILGRIM = { ...GUIDE, id: 'p-1', first_name: 'Amina', staff_role: 'pilgrim' };
const ORGANIZER = { ...GUIDE, id: 'o-1', first_name: 'Idris', staff_role: 'organizer' };
const MOBILE = { ...GUIDE, id: 'm-1', first_name: 'Salma', staff_role: 'mobile_organizer' };

const mocks = vi.hoisted(() => ({ push: vi.fn(), useStaff: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useStaff', () => ({ useStaff: mocks.useStaff }));

beforeEach(() => {
  mocks.push.mockReset();
  mocks.useStaff.mockReturnValue({ data: [GUIDE], isPending: false, error: null });
});

describe('staff list', () => {
  it('keeps the Dutch copy', async () => {
    render(<MedewerkersPage />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByRole('heading', { name: 'Medewerkers' })).toBeInTheDocument();
    expect(screen.getByText('Niet gekoppeld aan een actieve reisgroep')).toBeInTheDocument();
  });

  it('speaks English', async () => {
    render(<MedewerkersPage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByRole('heading', { name: 'Staff' })).toBeInTheDocument();
    expect(screen.getByText('1 staff member')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add new staff member' })).toBeInTheDocument();
    expect(screen.getByText('Yusuf')).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    render(<MedewerkersPage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByRole('heading', { name: 'الموظفون' })).toBeInTheDocument();
    expect(screen.getByText('موظف واحد')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إضافة موظف جديد' })).toBeInTheDocument();
  });

  it('shows the role of every member and opens the page of that role', async () => {
    mocks.useStaff.mockReturnValue({
      data: [GUIDE, STAFF_PILGRIM, ORGANIZER, MOBILE],
      isPending: false,
      error: null,
    });
    render(<MedewerkersPage />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByText('4 medewerkers')).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Yusuf.*Begeleider/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('row', { name: /Amina.*Reismedewerker/ }));
    expect(mocks.push).toHaveBeenLastCalledWith('/dashboard/organisator/pelgrims/p-1');
    await userEvent.click(screen.getByRole('row', { name: /Yusuf/ }));
    expect(mocks.push).toHaveBeenLastCalledWith('/dashboard/organisator/medewerkers/g-1');
    await userEvent.click(screen.getByRole('row', { name: /Idris.*Organisator/ }));
    expect(mocks.push).toHaveBeenLastCalledWith('/dashboard/organisator/organisatoren/o-1');
    await userEvent.click(screen.getByRole('row', { name: /Salma.*Organisator \(app\)/ }));
    expect(mocks.push).toHaveBeenLastCalledWith(
      '/dashboard/organisator/medewerkers/app-organisator/m-1',
    );
  });
});
