import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import MeldingenPage from '@/app/dashboard/organisator/meldingen/page';

// Card #703: the notifications page in English and Arabic. The message of an
// alert is stored text and is shown as it was written.

const ALERT = {
  id: 'alert-1',
  organization_id: 'org-1',
  category: 'financial',
  urgency: 'high',
  message: 'Betaling openstaand',
  action_link: null,
  is_resolved: false,
  resolved_at: null,
  resolved_by: null,
  created_at: '2026-12-10T10:00:00Z',
};

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({
    data: { organization_id: 'org-1', role: ['organizer'], auth_user_id: 'u-1' },
    isPending: false,
  }),
}));
vi.mock('@/hooks/queries/useAlerts', () => ({
  useAlerts: () => ({
    data: { alerts: [ALERT], resolvedByUserMap: {} },
    isPending: false,
  }),
  useResolveAlert: () => ({ mutateAsync: vi.fn() }),
}));

describe('notifications page', () => {
  it('speaks English', async () => {
    render(<MeldingenPage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByText('Total open')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Financial' })).toBeInTheDocument();
    expect(screen.getByText('Betaling openstaand')).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    render(<MeldingenPage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByRole('heading', { name: 'الإشعارات' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'مالي' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'وضع علامة تمت المعالجة' })).toBeInTheDocument();
  });
});
