import { Suspense } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import PelgrimProfielPage from '@/app/dashboard/organisator/pelgrims/[id]/page';

// Card #819: what the pilgrim page shows after "make independent".

const PILGRIM_ID = '11111111-1111-4111-8111-111111111111';
const PILGRIM = {
  id: PILGRIM_ID,
  first_name: 'Ali',
  last_name: 'Jansen',
  email: 'ali@example.test',
  organization_id: 'org1',
  auth_user_id: null,
  medical_conditions: '[]',
  wheelchair: false,
};
const EMPTY = { data: [], isPending: false };
const makeIndependent = vi.hoisted(() => vi.fn());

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
    usePilgrimDependentInfo: () => ({ data: { mainBooker: null }, isPending: false }),
    useCreatePilgrimNote: mutation,
    useDeletePilgrim: mutation,
    useDeletePilgrimDocument: mutation,
    useDeletePilgrimNote: mutation,
    useMakePilgrimIndependent: () => ({ isPending: false, mutateAsync: makeIndependent }),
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
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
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

const NOTICE =
  "De pelgrim is onafhankelijk gemaakt. Er is geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app.";
const DISABLED =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';

async function makeThePilgrimIndependent() {
  const wrapper = await intlWrapper('nl');
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense fallback={null}>
        <PelgrimProfielPage params={PARAMS} />
      </Suspense>
    </QueryClientProvider>,
    { wrapper },
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Gebruikersaccount aanmaken' }, { timeout: 10_000 }),
  );
  const email = document.getElementById('make-independent-email') as HTMLInputElement;
  const mobile = document.getElementById('make-independent-mobile') as HTMLInputElement;
  await userEvent.type(email, 'new@example.test');
  await userEvent.type(mobile, '612345678');
  await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
}

beforeEach(() => {
  makeIndependent.mockReset();
});

describe('make independent, app notices', () => {
  it('keeps on the page that no activation mail went out', async () => {
    makeIndependent.mockResolvedValue({ success: true, message: NOTICE });

    await makeThePilgrimIndependent();

    expect(await screen.findByText(NOTICE)).toBeInTheDocument();
  }, 30_000);

  it('shows in the dialog that the app is disabled', async () => {
    makeIndependent.mockResolvedValue({ success: false, message: DISABLED });

    await makeThePilgrimIndependent();

    expect(await screen.findByText(DISABLED)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeInTheDocument();
  }, 30_000);
});
