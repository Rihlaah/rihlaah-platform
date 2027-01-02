import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { chooseRole } from '../../stubs/choose-role';
import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuweMedewerkerPage from '@/app/dashboard/organisator/medewerkers/nieuw/page';

// Card #819: adding a begeleider must say that no mail went out, and keep saying it.

const mocks = vi.hoisted(() => ({ createGuide: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@/lib/actions/guides', () => ({ createGuide: mocks.createGuide }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/staff/NewPilgrimForm', () => ({ default: () => null }));
vi.mock('@/components/organizer/staff/NewOrganizerPanel', () => ({ default: () => null }));
vi.mock('@/components/organizer/staff/NewMobileOrganizerPanel', () => ({ default: () => null }));
vi.mock('@/components/organizer/OwnAppSignInNotice', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));

const NOTICE =
  "Begeleider toegevoegd, maar er is geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app.";
const DISABLED =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
const LIST = '/dashboard/organisator/medewerkers';

async function submitForm() {
  const view = render(<NieuweMedewerkerPage />, { wrapper: await intlWrapper('nl') });
  await chooseRole('Begeleider');
  fireEvent.submit(view.container.querySelector('form') as HTMLFormElement);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('new guide, app notices', () => {
  it('stays on the page with a warning when no mail could be sent', async () => {
    mocks.createGuide.mockResolvedValue({
      success: true,
      message: NOTICE,
      guideId: 'guide-1',
      accountPagesMissing: true,
    });

    await submitForm();

    expect(await screen.findByRole('status')).toHaveTextContent(NOTICE);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aanmaken' })).not.toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Naar medewerkers' }));
    expect(mocks.push).toHaveBeenCalledWith(LIST);
  });

  it('goes to the list when the mail went out', async () => {
    mocks.createGuide.mockResolvedValue({ success: true, message: 'ok', guideId: 'guide-1' });

    await submitForm();

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith(LIST));
  });

  it('shows why a disabled app takes no new guide', async () => {
    mocks.createGuide.mockResolvedValue({ success: false, message: DISABLED });

    await submitForm();

    expect(await screen.findByText(DISABLED)).toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
