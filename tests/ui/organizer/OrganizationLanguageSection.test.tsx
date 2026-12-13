import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import OrganizationLanguageSection from '@/components/organizer/OrganizationLanguageSection';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the organisation's default language (e-mails and public pages for
// people whose language is unknown), editable on "Mijn organisatie".

const mocks = vi.hoisted(() => ({ mutateAsync: vi.fn(), toast: vi.fn() }));

vi.mock('sonner', () => ({ toast: { custom: mocks.toast } }));
vi.mock('@/hooks/queries/useOrganizations', () => ({
  useUpdateOrganization: () => ({ mutateAsync: mocks.mutateAsync, isPending: false }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.mutateAsync.mockResolvedValue({});
});

describe('OrganizationLanguageSection', () => {
  it('offers the enabled languages by their own names, the current one selected', async () => {
    render(<OrganizationLanguageSection organizationId="org-1" defaultLocale="nl" />, {
      wrapper: await intlWrapper('nl'),
    });

    const select = screen.getByRole('combobox', { name: 'Standaardtaal' });
    expect(select).toHaveValue('nl');
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toEqual(['English', 'Nederlands', 'العربية']);
  });

  it('treats a missing or disabled value as Dutch, the column default', async () => {
    render(<OrganizationLanguageSection organizationId="org-1" defaultLocale="de" />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(screen.getByRole('combobox', { name: 'Standaardtaal' })).toHaveValue('nl');
  });

  it('saves through the organisation update and confirms with a toast', async () => {
    render(<OrganizationLanguageSection organizationId="org-1" defaultLocale="nl" />, {
      wrapper: await intlWrapper('nl'),
    });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Standaardtaal' }), 'ar');
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      organizationId: 'org-1',
      formData: { defaultLocale: 'ar' },
    });
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledTimes(1));
  });

  it('shows an error when the save fails', async () => {
    mocks.mutateAsync.mockRejectedValue(new Error('denied'));
    render(<OrganizationLanguageSection organizationId="org-1" defaultLocale="nl" />, {
      wrapper: await intlWrapper('en'),
    });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Default language' }), 'en');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText('The default language could not be saved. Please try again.'),
    ).toBeInTheDocument();
  });
});
