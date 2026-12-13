import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { options, person } from '../../../unit/lib/booking-amendment/amendment-wizard-fixtures';
import { installFakeApi, previewFixture, renderWizard } from './amendment-wizard-harness';

// Card #646 follow-up: no accidental loss of wizard input.

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => '00000000-0000-4000-8000-000000000003',
}));

const omar = person(20, ['Omar', 'Haddou'], { type: 'main', email: 'wc01@x.nl' });
const leila = person(21, ['Leila', 'Haddou'], { email: 'wc03@x.nl' });

function backdrop(): HTMLElement {
  return screen.getByTestId('amendment-wizard').closest('.fixed') as HTMLElement;
}

async function makeChange(user: ReturnType<typeof renderWizard>['user']) {
  await screen.findByTestId('amendment-step-trip');
  await user.click(screen.getByRole('button', { name: 'Volgende' }));
  await user.click(screen.getByRole('button', { name: 'Verwijderen Leila Haddou' }));
}

describe('BookingAmendmentWizard close guard', () => {
  let confirmSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    installFakeApi({
      options: options({ persons: [omar, leila] }),
      preview: () => ({ status: 200, body: previewFixture() }),
      apply: () => ({ status: 200, body: { success: true } }),
      calls: [],
    });
    confirmSpy = vi.spyOn(window, 'confirm');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    confirmSpy.mockRestore();
  });

  it('closes on a backdrop click without asking while nothing changed', async () => {
    const { onClose } = renderWizard();
    await screen.findByTestId('amendment-step-trip');
    fireEvent.click(backdrop());
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks "Wijzigingen verwerpen?" on a backdrop click once something changed', async () => {
    confirmSpy.mockReturnValue(false);
    const { user, onClose } = renderWizard();
    await makeChange(user);
    fireEvent.click(backdrop());
    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('Wijzigingen verwerpen?'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Wordt verwijderd')).toBeInTheDocument();
  });

  it('closes via the close button and Annuleren only after confirming', async () => {
    confirmSpy.mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { user, onClose } = renderWizard();
    await makeChange(user);
    await user.click(screen.getByRole('button', { name: 'Sluiten' }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(confirmSpy).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape (the modal has no Escape close)', async () => {
    const { user, onClose } = renderWizard();
    await makeChange(user);
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });
});
