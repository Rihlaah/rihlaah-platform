import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuweMedewerkerPage from '@/app/dashboard/organisator/medewerkers/nieuw/page';

// Card #703: the new guide form in Dutch, English and Arabic.
// Card #869: it is one of the two forms of "Nieuwe medewerker".

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@/lib/actions/guides', () => ({ createGuide: vi.fn() }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/staff/NewPilgrimForm', () => ({ default: () => null }));
vi.mock('@/components/organizer/staff/NewOrganizerPanel', () => ({ default: () => null }));
vi.mock('@/components/organizer/staff/NewMobileOrganizerPanel', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));

async function renderGuideForm(locale: 'nl' | 'en' | 'ar') {
  render(<NieuweMedewerkerPage />, { wrapper: await intlWrapper(locale) });
  await userEvent.click(screen.getByRole('combobox'));
  await userEvent.click(screen.getAllByRole('option')[0]);
}

describe('new guide form', () => {
  it('keeps the Dutch copy', async () => {
    await renderGuideForm('nl');
    expect(screen.getByText('Nieuwe medewerker')).toBeInTheDocument();
    expect(screen.getByText('Voornaam *')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aanmaken' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Broer/Zus' })).toHaveValue('Broer/Zus');
  });

  it('speaks English and keeps stored option values', async () => {
    await renderGuideForm('en');
    expect(screen.getByText('New staff member')).toBeInTheDocument();
    expect(screen.getByText('First name *')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Brother/Sister' })).toHaveValue('Broer/Zus');
    expect(screen.getByRole('option', { name: 'Valid' })).toHaveValue('Valid');
  });

  it('speaks Arabic', async () => {
    await renderGuideForm('ar');
    expect(screen.getByText('موظف جديد')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إنشاء' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'الأخ أو الأخت' })).toHaveValue('Broer/Zus');
  });
});
