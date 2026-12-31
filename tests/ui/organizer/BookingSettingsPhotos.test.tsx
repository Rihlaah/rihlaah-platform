import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

// The booking settings of the organisation offer the same cover photos, video, gallery
// and FAQ groups as the booking settings of one trip.

const HEADER = 'https://cdn.test/header.jpg';
const NEW = 'https://cdn.test/new.jpg';

const mocks = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  save: vi.fn(),
  upload: vi.fn(),
}));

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
  useOrgBookingSettings: () => ({ data: mocks.settings, error: null, isPending: false }),
  useUpdateOrgBookingSettings: () => ({ mutateAsync: mocks.save }),
  useUploadOrgBrandingImage: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/lib/booking-settings/trip-photo-upload', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  uploadTripPhotos: mocks.upload,
}));

const { default: BoekingenInstellingenPage } =
  await import('@/app/dashboard/organisator/boekingen/instellingen/page');
const wrapper = await intlWrapper('en');

function card(title: string): HTMLElement {
  return screen.getByRole('heading', { name: title }).closest('.shadow') as HTMLElement;
}

function openSection(title: string): HTMLElement {
  render(<BoekingenInstellingenPage />, { wrapper });
  fireEvent.click(within(card(title)).getByRole('button', { name: 'Edit' }));
  return card(title);
}

async function choosePhoto(section: HTMLElement, label: string) {
  const files = [new File(['x'], 'new.png', { type: 'image/png' })];
  await act(async () => {
    fireEvent.change(within(section).getByLabelText(label), { target: { files } });
  });
}

async function savedPayload(section: HTMLElement) {
  fireEvent.click(within(section).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
  return mocks.save.mock.calls[0][0];
}

beforeEach(() => {
  mocks.settings = { branding_header_image_url: HEADER, modal_config: null };
  mocks.save.mockReset().mockResolvedValue({});
  mocks.upload.mockReset().mockResolvedValue({ urls: [NEW], problem: null });
});

describe('organisation booking settings: photos, video and FAQ groups', () => {
  it('adds a cover photo after the existing header image', async () => {
    const section = openSection('Trip information modal');
    await choosePhoto(section, 'Add cover photos');

    expect(mocks.upload).toHaveBeenCalledWith(
      expect.objectContaining({ owner: { organizationId: 'org-1' }, kind: 'cover' }),
    );
    expect(await savedPayload(section)).toMatchObject({
      branding_header_image_url: HEADER,
      modal_config: {
        header_image_urls: [HEADER, NEW],
        header_image_url: HEADER,
        text_items: [],
      },
    });
  });

  it('offers the video link', () => {
    const section = openSection('Trip information modal');
    expect(within(section).getByRole('button', { name: 'Add video' })).toBeInTheDocument();
  });

  it('saves gallery photos without touching the cover photo', async () => {
    const section = openSection('Gallery photos');
    await choosePhoto(section, 'Add gallery photos');

    const payload = await savedPayload(section);
    expect(payload.branding_header_image_url).toBe(HEADER);
    expect(payload.modal_config.gallery_image_urls).toEqual([NEW]);
    expect(payload.modal_config).not.toHaveProperty('header_image_urls');
  });

  it('drops an upload that finishes after the section was closed', async () => {
    let finish: (outcome: unknown) => void = () => {};
    mocks.upload.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const section = openSection('Gallery photos');
    await choosePhoto(section, 'Add gallery photos');
    fireEvent.click(within(section).getByRole('button', { name: /cancel/i }));
    fireEvent.click(within(card('Deposit')).getByRole('button', { name: 'Edit' }));
    await act(async () => finish({ urls: [NEW], problem: null }));

    expect((await savedPayload(card('Deposit'))).modal_config).toBeNull();
  });

  it('shows and edits the group of a FAQ question', async () => {
    mocks.settings = { faq_default: [{ question: 'Q', answer: 'A', category: 'Payments' }] };
    const section = openSection('Frequently asked questions');
    const group = within(section).getByLabelText('Group');
    expect(group).toHaveValue('Payments');
    fireEvent.change(group, { target: { value: 'Practical' } });

    expect((await savedPayload(section)).faq_default).toEqual([
      { order: 1, question: 'Q', answer: 'A', category: 'Practical' },
    ]);
  });
});
