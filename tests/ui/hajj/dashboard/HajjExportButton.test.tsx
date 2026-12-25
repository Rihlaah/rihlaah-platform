import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import HajjExportButton from '@/components/hajj/dashboard/HajjExportButton';

import { intlRenderers } from '../../../stubs/intl-render';

const { render } = intlRenderers();

// Card #683: the "Exporteren (CSV)" button: exports the season and search that are shown, says so
// when a search is active, is disabled with a reason without registrations, and shows an error.

const mocks = vi.hoisted(() => ({ downloadHajjFile: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  downloadHajjFile: mocks.downloadHajjFile,
}));

const createObjectURL = vi.fn(() => 'blob:export');
const revokeObjectURL = vi.fn();
const click = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  createObjectURL.mockReturnValue('blob:export');
  vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(click);
  mocks.downloadHajjFile.mockResolvedValue({
    blob: new Blob(['"a"']),
    filename: 'hadj-aanmeldingen-mei-2027-2026-12-10.csv',
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderButton(props: Partial<React.ComponentProps<typeof HajjExportButton>> = {}) {
  return render(<HajjExportButton seasonSlug="hadj-mei-2027" search="" total={3} {...props} />);
}

describe('HajjExportButton', () => {
  it('downloads the shown season', async () => {
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'Exporteren (CSV)' }));

    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(mocks.downloadHajjFile).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/export?season=hadj-mei-2027',
    );
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:export');
  });

  it('exports the chosen status only', async () => {
    renderButton({ status: 'no_package' });

    await userEvent.click(screen.getByRole('button', { name: 'Exporteren (CSV)' }));

    await waitFor(() => expect(mocks.downloadHajjFile).toHaveBeenCalled());
    expect(mocks.downloadHajjFile).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/export?season=hadj-mei-2027&status=no_package',
    );
  });

  it('exports the active search and says so', async () => {
    renderButton({ search: 'jansen & zn' });

    expect(screen.getByText(/alleen de aanmeldingen die bij “jansen & zn” passen/i)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Exporteren (CSV)' }));

    await waitFor(() => expect(mocks.downloadHajjFile).toHaveBeenCalled());
    expect(mocks.downloadHajjFile).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/export?season=hadj-mei-2027&q=jansen+%26+zn',
    );
  });

  it('shows no search line without a search', () => {
    renderButton();

    expect(screen.queryByText(/alleen de aanmeldingen/i)).not.toBeInTheDocument();
  });

  it('is disabled with a reason when the season has no registrations', () => {
    renderButton({ total: 0 });

    const button = screen.getByRole('button', { name: 'Exporteren (CSV)' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'Er zijn geen aanmeldingen om te exporteren.');
  });

  it('is busy while the file is prepared', async () => {
    let finish: (file: { blob: Blob; filename: string }) => void = () => undefined;
    mocks.downloadHajjFile.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'Exporteren (CSV)' }));

    expect(await screen.findByRole('button', { name: 'Exporteren…' })).toBeDisabled();
    finish({ blob: new Blob(['x']), filename: 'a.csv' });
    expect(await screen.findByRole('button', { name: 'Exporteren (CSV)' })).toBeEnabled();
  });

  it('shows the message of a refused export', async () => {
    mocks.downloadHajjFile.mockRejectedValue(new Error('Verfijn de zoekopdracht'));
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'Exporteren (CSV)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Verfijn de zoekopdracht');
    expect(click).not.toHaveBeenCalled();
  });

  it('shows the normal error notice for any other failure', async () => {
    mocks.downloadHajjFile.mockRejectedValue(new HajjDashboardHttpError(500));
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'Exporteren (CSV)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Er is een fout opgetreden bij het exporteren van de aanmeldingen.',
    );
  });
});
