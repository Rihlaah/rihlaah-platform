import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #787: the booking settings page sets the organisation's default
// accommodation image: upload, remove (back to the standard image) and save.

const DEFAULT_URL = 'https://cdn.test/storage/v1/object/public/organization-logos/default.jpg';
const NEW_URL = 'https://cdn.test/storage/v1/object/public/organization-logos/new.jpg';

const state = vi.hoisted(() => ({ settings: {} as Record<string, unknown> }));
const saveMock = vi.hoisted(() => vi.fn());
const uploadMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { getSession: vi.fn() } } }));
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-mock', variable: '--font-lexend' }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/ui/RichTextEditor', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: vi.fn() }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useSettings', () => ({
  useOrgBookingSettings: () => ({ data: state.settings, error: null, isPending: false }),
  useUpdateOrgBookingSettings: () => ({ mutateAsync: saveMock, isPending: false }),
  useUploadOrgBrandingImage: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/lib/booking-settings/accommodation-image', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  uploadAccommodationImage: uploadMock,
}));

const { default: BoekingenInstellingenPage } =
  await import('@/app/dashboard/organisator/boekingen/instellingen/page');

async function renderPage() {
  render(<BoekingenInstellingenPage />, { wrapper: await intlWrapper('en') });
  return screen.getByRole('heading', { name: 'Default accommodation image' }).closest('.shadow');
}

function editSection(section: Element | null) {
  fireEvent.click(within(section as HTMLElement).getByRole('button', { name: 'Edit' }));
}

async function save() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  });
}

function savedPayload(): Record<string, unknown> {
  return saveMock.mock.calls.at(-1)![0] as Record<string, unknown>;
}

beforeEach(() => {
  state.settings = {};
  saveMock.mockReset();
  saveMock.mockResolvedValue({});
  uploadMock.mockReset();
});

describe('booking settings, default accommodation image', () => {
  it('shows the Rihlaah standard image while the organisation has no default', async () => {
    const section = await renderPage();

    expect(within(section as HTMLElement).getByText('Rihlaah default image')).toBeInTheDocument();
  });

  it('uploads a default and saves its URL', async () => {
    uploadMock.mockResolvedValue({ url: NEW_URL, problem: null });
    const section = await renderPage();
    editSection(section);

    const input = (section as HTMLElement).querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, {
        target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
      });
    });
    await save();

    expect(uploadMock).toHaveBeenCalledWith({
      owner: { organizationId: 'org-1' },
      file: expect.any(File),
    });
    expect(savedPayload().default_accommodation_image_url).toBe(NEW_URL);
  });

  it('removes the default so the standard image returns', async () => {
    state.settings = { default_accommodation_image_url: DEFAULT_URL };
    const section = await renderPage();
    editSection(section);

    fireEvent.click(within(section as HTMLElement).getByRole('button', { name: 'Remove photo 1' }));
    expect(within(section as HTMLElement).getByText('Rihlaah default image')).toBeInTheDocument();
    await save();

    expect(savedPayload().default_accommodation_image_url).toBeNull();
  });
});
