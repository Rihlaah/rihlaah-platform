import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuweBegeleiderPage from '@/app/dashboard/organisator/begeleiders/nieuw/page';

// Card #703: the new guide form in Dutch, English and Arabic.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@/lib/actions/guides', () => ({ createGuide: vi.fn() }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));

describe('new guide form', () => {
  it('keeps the Dutch copy', async () => {
    render(<NieuweBegeleiderPage />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByText('Nieuwe begeleider')).toBeInTheDocument();
    expect(screen.getByText('Voornaam *')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aanmaken' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Broer/Zus' })).toHaveValue('Broer/Zus');
  });

  it('speaks English and keeps stored option values', async () => {
    render(<NieuweBegeleiderPage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByText('New guide')).toBeInTheDocument();
    expect(screen.getByText('First name *')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Brother/Sister' })).toHaveValue('Broer/Zus');
    expect(screen.getByRole('option', { name: 'Valid' })).toHaveValue('Valid');
  });

  it('speaks Arabic', async () => {
    render(<NieuweBegeleiderPage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByText('مرشد جديد')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إنشاء' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'الأخ أو الأخت' })).toHaveValue('Broer/Zus');
  });
});
