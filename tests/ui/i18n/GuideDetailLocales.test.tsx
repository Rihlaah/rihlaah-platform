import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import GuideProfilePage from '@/app/dashboard/organisator/medewerkers/[guideId]/page';

// Card #703: the guide detail page in Dutch, English and Arabic. Names, e-mail
// addresses and phone numbers are data; stored values stay as they are.

const GUIDE = {
  id: 'g-1',
  organization_id: 'org-1',
  first_name: 'Yusuf',
  last_name: 'Aydin',
  email: 'yusuf@example.com',
  mobile: '+31612345678',
  gender: 'male',
  preferred_language: 'Engels',
  date_of_birth: '1990-05-01',
  visa_status: 'Valid',
  emergency_contact_relationship: 'Broer/Zus',
  medical_conditions: '',
  app_version: '',
  document_verification_status: 'complete',
};

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({ guideId: 'g-1' }),
}));
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }) }),
      }),
    }),
  },
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/components/organizer/AccountActivationResendButton', () => ({ default: () => null }));
vi.mock('@/components/modals/StaffPasswordResetModal', () => ({ default: () => null }));
vi.mock('@/components/modals/ReauthDialog', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useLoginEmailChange', () => ({
  useLoginEmailChange: () => ({ request: vi.fn(), dialogProps: {} }),
}));
vi.mock('@/hooks/useStaffPasswordReset', () => ({
  useStaffPasswordReset: () => ({ open: vi.fn() }),
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));

const idleMutation = { mutateAsync: vi.fn(), isPending: false };
vi.mock('@/hooks/queries/useGuides', () => ({
  useGuide: () => ({ data: GUIDE, isPending: false, isError: false }),
  useGuideDocuments: () => ({ data: [], isPending: false, isError: false }),
  useGuideTravels: () => ({
    data: [
      {
        id: 't-1',
        travel_date: '2027-05-01',
        travel_name: 'Umrah Mei',
        travel_status: 'on_trip',
      },
    ],
    isPending: false,
    isError: false,
  }),
  useUpdateGuide: () => idleMutation,
  useDeleteGuide: () => idleMutation,
  useUpdateGuideUserStatus: () => idleMutation,
  useUpdateGuideProfilePhoto: () => idleMutation,
  useUploadGuideDocument: () => idleMutation,
  useOverwriteGuideDocument: () => idleMutation,
  useDeleteGuideDocument: () => idleMutation,
}));

describe('guide detail page', () => {
  it('keeps the Dutch copy and raw stored values', async () => {
    render(<GuideProfilePage />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByText('Persoonsgegevens')).toBeInTheDocument();
    expect(screen.getByText('Toegang & appgebruik')).toBeInTheDocument();
    expect(screen.getByText('Op reis')).toBeInTheDocument();
    expect(screen.getByText('Nog niet geopend')).toBeInTheDocument();
    expect(screen.getByText('Valid')).toBeInTheDocument();
    expect(screen.getByText('01-05-1990')).toBeInTheDocument();
    expect(screen.getByText('Complete')).toBeInTheDocument();
  });

  it('speaks English and keeps names as data', async () => {
    render(<GuideProfilePage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByText('Personal details')).toBeInTheDocument();
    expect(screen.getByText('On trip')).toBeInTheDocument();
    expect(screen.getByText('Not opened yet')).toBeInTheDocument();
    expect(screen.getByText('Brother/Sister')).toBeInTheDocument();
    expect(screen.getByText('Yusuf Aydin')).toBeInTheDocument();
    expect(screen.getByText('Umrah Mei')).toBeInTheDocument();
  });

  it('speaks Arabic and isolates the e-mail address', async () => {
    render(<GuideProfilePage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByText('البيانات الشخصية')).toBeInTheDocument();
    expect(screen.getByText('في الرحلة')).toBeInTheDocument();
    expect(screen.getByText('لم يفتح بعد')).toBeInTheDocument();
    expect(screen.getByText('yusuf@example.com')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByText('\u206601-05-1990\u2069')).toBeInTheDocument();
  });
});
