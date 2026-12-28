import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import EditOrganizerPage from '@/app/dashboard/organisator/organisatoren/[organizerId]/page';

// Card #703: the organizer edit page in nl, en and ar. Data hooks are stubbed.

const ORGANIZER = {
  id: 'o1',
  organization_id: 'org1',
  first_name: 'Ali',
  last_name: 'Jansen',
  email: 'ali@example.nl',
  mobile: '+31612345678',
  status: 'active',
};

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ organizerId: 'o1' }),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useOrganizations', () => ({
  DeleteRefusedError: class DeleteRefusedError extends Error {},
  useOrganizer: () => ({ data: ORGANIZER, isPending: false, isError: false }),
  useUpdateOrganizer: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useDeleteOrganizer: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useLoginEmailChange', () => ({
  useLoginEmailChange: () => ({ request: vi.fn(), dialogProps: {} }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/modals/ReauthDialog', () => ({ default: () => null }));

describe('EditOrganizerPage', () => {
  it.each([
    ['nl', 'Organisator bewerken', 'Voornaam', 'Verwijder'],
    ['en', 'Edit organizer', 'First name', 'Delete'],
    ['ar', 'تعديل المنظِّم', 'الاسم الأول', 'حذف'],
  ] as const)('shows the %s texts', async (locale, title, firstName, remove) => {
    render(<EditOrganizerPage />, { wrapper: await intlWrapper(locale) });
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByText(firstName)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: remove })).toBeInTheDocument();
    expect(screen.getByDisplayValue('ali@example.nl')).toHaveAttribute('dir', 'ltr');
  });
});
