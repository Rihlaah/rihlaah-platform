import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import MijnOrganizationPage from '@/app/dashboard/organisator/mijn-organisatie/page';

// Card #703: Mijn organisatie in nl, en and ar. Data hooks are stubbed.

const ORGANIZATION = {
  id: 'org1',
  company_name: 'Reisbureau Noor',
  email: 'info@noor.nl',
  phone: '+31201234567',
  mobile: '+31612345678',
  address: 'Kerkstraat 1',
  postal_code: '1011 AB',
  city: 'Amsterdam',
  contact_first_name: 'Noor',
  contact_last_name: 'Bakker',
  contact_mobile: null,
  contact_email: null,
  iban: null,
  billing_email: null,
  vat_number: null,
  coc_number: null,
  payment_processor: 'stripe',
  subscription_plan: null,
  default_locale: null,
};
const NO_DATA = { data: undefined, isPending: false };

vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useOrganizations', () => ({
  useOrganization: () => ({ data: ORGANIZATION, isPending: false }),
  useUpdateOrganization: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock('@/hooks/queries/useStripeConnectStatus', () => ({
  useStripeConnectStatus: () => 'not-connected',
}));
vi.mock('@/hooks/queries/useSubscriptions', () => ({
  useOrganizationSubscriptionByOrg: () => NO_DATA,
  usePlan: () => NO_DATA,
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({ ensureSession: async () => true, handleSessionExpired: vi.fn() }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/OrganizationLanguageSection', () => ({ default: () => null }));

describe('Mijn organisatie page', () => {
  it.each([
    ['nl', 'Organisatiegegevens', 'Bedrijfsnaam', 'Geen plan gevonden'],
    ['en', 'Organisation details', 'Company name', 'No plan found'],
    ['ar', 'بيانات الشركة', 'اسم الشركة', 'لم يتم العثور على خطة'],
  ] as const)('shows the %s texts', async (locale, section, field, noPlan) => {
    const Intl = await intlWrapper(locale);
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <MijnOrganizationPage />
      </QueryClientProvider>,
      { wrapper: Intl },
    );
    expect(await screen.findByText(section)).toBeInTheDocument();
    expect(screen.getByText(field)).toBeInTheDocument();
    expect(screen.getByText(noPlan)).toBeInTheDocument();
    // Card #869: organizers are managed on "Medewerkers".
    expect(screen.queryByRole('heading', { name: /rganisator|rganizer|منظم/ })).toBeNull();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reisbureau Noor' })).toBeInTheDocument();
  });
});
