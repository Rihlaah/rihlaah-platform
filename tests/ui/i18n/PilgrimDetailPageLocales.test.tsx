import { Suspense } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import PelgrimProfielPage from '@/app/dashboard/organisator/pelgrims/[id]/page';

// Card #703: the pilgrim detail page in nl, en and ar. Data hooks are stubbed.

const PILGRIM_ID = '11111111-1111-4111-8111-111111111111';
const PILGRIM = {
  id: PILGRIM_ID,
  first_name: 'Ali',
  last_name: 'Jansen',
  email: 'ali@example.nl',
  mobile: '612345678',
  country_code: 'NL',
  gender: 'male',
  nationality: 'Marokkaanse',
  preferred_language: 'Nederlands',
  organization_id: 'org1',
  auth_user_id: null,
  medical_conditions: '["Epilepsie"]',
  wheelchair: false,
};
const EMPTY = { data: [], isPending: false };
const NONE = { data: undefined, isPending: false };

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 'u1', organization_id: 'org1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/usePilgrims', () => {
  const mutation = () => ({ isPending: false, mutateAsync: vi.fn() });
  return {
    usePilgrim: () => ({ data: PILGRIM, isPending: false }),
    usePilgrimBookings: () => EMPTY,
    usePilgrimTrips: () => EMPTY,
    usePilgrimRelationships: () => EMPTY,
    usePilgrimNotes: () => EMPTY,
    usePilgrimDocuments: () => EMPTY,
    usePilgrimDependentInfo: () => NONE,
    useCreatePilgrimNote: mutation,
    useDeletePilgrim: mutation,
    useDeletePilgrimDocument: mutation,
    useDeletePilgrimNote: mutation,
    useMakePilgrimIndependent: mutation,
    useOverwritePilgrimDocument: mutation,
    useResendPassportUpdateLink: mutation,
    useUpdatePilgrim: mutation,
    useUpdatePilgrimNote: mutation,
    useUpdatePilgrimRelationship: mutation,
    useUpdatePilgrimUserStatus: mutation,
  };
});
vi.mock('@/lib/actions/pilgrims', () => ({
  computeWindowStatus: async () => ({ isWindowOpen: false, availableFrom: null }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({ ensureSession: async () => true, handleSessionExpired: vi.fn() }),
}));
vi.mock('@/hooks/useStaffPasswordReset', () => ({
  useStaffPasswordReset: () => ({ open: vi.fn() }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/modals/StaffPasswordResetModal', () => ({ default: () => null }));
vi.mock('@/components/organizer/AccountActivationResendButton', () => ({ default: () => null }));
vi.mock('@/components/forms/DocumentStatusSelect', () => ({ default: () => null }));
vi.mock('@/components/pilgrim/MailLogSection', () => ({ default: () => null }));
vi.mock('@/app/dashboard/organisator/pelgrims/[id]/PilgrimVisasSection', () => ({
  default: () => null,
}));

// React's `use` reads a settled thenable without suspending.
const PARAMS = Object.assign(Promise.resolve({ id: PILGRIM_ID }), {
  status: 'fulfilled',
  value: { id: PILGRIM_ID },
});

async function renderPage(locale: 'nl' | 'en' | 'ar') {
  const Intl = await intlWrapper(locale);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense fallback={null}>
        <PelgrimProfielPage params={PARAMS} />
      </Suspense>
    </QueryClientProvider>,
    { wrapper: Intl },
  );
}

describe('pilgrim detail page', () => {
  it.each([
    ['nl', 'Persoonsgegevens', 'Marokkaanse', 'Man', 'Epilepsie'],
    ['en', 'Personal details', 'Moroccan', 'Male', 'Epilepsy'],
    ['ar', 'البيانات الشخصية', 'مغربية', 'ذكر', 'الصرع'],
  ] as const)(
    'shows the %s texts',
    async (locale, section, nationality, gender, condition) => {
      await renderPage(locale);
      expect(await screen.findByText(section, {}, { timeout: 5000 })).toBeInTheDocument();
      expect(screen.getByText(nationality)).toBeInTheDocument();
      expect(screen.getByText(gender)).toBeInTheDocument();
      expect(screen.getByText(condition)).toBeInTheDocument();
    },
    30_000,
  );
});
