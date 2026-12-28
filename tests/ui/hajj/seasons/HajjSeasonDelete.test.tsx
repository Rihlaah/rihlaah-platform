import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import HajjSeasonDelete from '@/components/hajj/seasons/HajjSeasonDelete';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjSeasonStatus } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #764: deleting a season that is not published, after a warning that it cannot be undone.

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock('@/lib/repositories/hajj-season-admin-client', () => ({
  requestHajjSeasons: mocks.request,
}));

const wrapper = await intlWrapper('nl');

function renderDelete(status: HajjSeasonStatus, registrationCount = 0) {
  const onDeleted = vi.fn();
  const season = { id: 's1', name: 'Hadj mei 2027', status, registrationCount };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HajjSeasonDelete season={season} onDeleted={onDeleted} />
    </QueryClientProvider>,
    { wrapper },
  );
  return onDeleted;
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => vi.resetAllMocks());

describe('HajjSeasonDelete', () => {
  it('warns that it cannot be undone and what goes with it, and then deletes', async () => {
    mocks.request.mockResolvedValue({ deleted: true });
    const onDeleted = renderDelete('draft', 5);

    await click('Verwijderen');
    const warning = screen.getByText(/Weet u zeker dat u Hadj mei 2027 wilt verwijderen\?/);
    expect(warning).toHaveTextContent('U kunt dit niet herstellen.');
    expect(warning).toHaveTextContent('Ook alle 5 aanmeldingen worden verwijderd');
    expect(mocks.request).not.toHaveBeenCalled();
    await click('Ja, verwijderen');

    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(mocks.request).toHaveBeenCalledWith('/api/organizer/hajj/seasons/s1', {
      method: 'DELETE',
    });
    expect(screen.queryByText(/Weet u zeker/)).toBeNull();
  });

  it('keeps the season when the warning is cancelled', async () => {
    renderDelete('archived');

    await click('Verwijderen');
    await click('Annuleren');

    expect(mocks.request).not.toHaveBeenCalled();
  });

  it('shows in the warning why it was refused', async () => {
    const message = 'Dit seizoen kan in de huidige status niet worden gewijzigd.';
    mocks.request.mockRejectedValue(new HajjSeasonApiError(409, message));
    const onDeleted = renderDelete('draft');

    await click('Verwijderen');
    await click('Ja, verwijderen');

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('is not there for a published season', () => {
    renderDelete('published');

    expect(screen.queryByRole('button')).toBeNull();
  });
});
