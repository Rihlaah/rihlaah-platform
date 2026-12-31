import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TripCoverPhotosField from '@/components/organizer/booking-settings/TripCoverPhotosField';
import TripGalleryPhotosCard from '@/components/organizer/booking-settings/TripGalleryPhotosCard';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

import type { TripPhotoUploadOutcome } from '@/lib/booking-settings/trip-photo-upload';

// Card #757: the cover photos field and the gallery photos card of the trip
// booking settings. They edit a copy of the modal config through functional
// updates, so an upload that finishes late never overwrites other edits.

const uploadMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/booking-settings/trip-photo-upload', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  uploadTripPhotos: uploadMock,
}));

const TRIP_ID = 'trip-1';
const A = 'https://cdn.test/a.jpg';
const B = 'https://cdn.test/b.jpg';
const C = 'https://cdn.test/c.jpg';
const NEW = 'https://cdn.test/new.jpg';

function png(name = 'new.png') {
  return new File(['x'], name, { type: 'image/png' });
}

function outcome(urls: string[], problem: TripPhotoUploadOutcome['problem'] = null) {
  return { urls, problem } satisfies TripPhotoUploadOutcome;
}

function lastUpdate(onConfigChange: ReturnType<typeof vi.fn>, config: unknown) {
  const update = onConfigChange.mock.calls.at(-1)![0] as (config: unknown) => unknown;
  return update(config);
}

async function renderCover(props: Partial<React.ComponentProps<typeof TripCoverPhotosField>> = {}) {
  const onConfigChange = vi.fn();
  const onError = vi.fn();
  render(
    <TripCoverPhotosField
      owner={{ tripId: TRIP_ID }}
      isEditing
      savedConfig={{}}
      editConfig={{ header_image_urls: [A, B], header_image_url: A, promotion_label: 'Deal' }}
      fallbackUrl={null}
      onConfigChange={onConfigChange}
      onError={onError}
      {...props}
    />,
    { wrapper: await intlWrapper('en') },
  );
  return { onConfigChange, onError };
}

async function chooseFiles(label: string, files: File[]) {
  const input = screen.getByLabelText(label) as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { files } });
  });
}

beforeEach(() => {
  uploadMock.mockReset();
});

describe('TripCoverPhotosField, viewing', () => {
  it('shows the saved cover photos in order', async () => {
    await renderCover({
      isEditing: false,
      savedConfig: { header_image_urls: [A, B], header_image_url: A },
      editConfig: undefined,
    });

    expect(screen.getByText('Cover photos')).toBeInTheDocument();
    expect(screen.getAllByRole('img').map((image) => image.getAttribute('alt'))).toEqual([
      'Cover photo 1',
      'Cover photo 2',
    ]);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('counts a trip with only the old single cover as a list of one', async () => {
    await renderCover({
      isEditing: false,
      savedConfig: { header_image_url: A },
      editConfig: undefined,
    });

    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('shows the header image of the organisation while the trip has no cover photo', async () => {
    await renderCover({
      isEditing: false,
      savedConfig: {},
      editConfig: undefined,
      fallbackUrl: 'https://cdn.test/org-header.jpg',
    });

    expect(screen.getByRole('img', { name: 'Cover photo' })).toBeInTheDocument();
    expect(screen.queryByText('No cover photo uploaded')).toBeNull();
  });

  it('says there is no cover photo when there is none at all', async () => {
    await renderCover({ isEditing: false, savedConfig: {}, editConfig: undefined });

    expect(screen.getByText('No cover photo uploaded')).toBeInTheDocument();
  });
});

const WATCH_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const THUMBNAIL = 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg';

function videoImage(): HTMLElement {
  return screen.getByAltText('Video');
}

describe('TripCoverPhotosField, video tile', () => {
  it('shows the saved video as the last tile with its thumbnail and no controls when viewing', async () => {
    await renderCover({
      isEditing: false,
      savedConfig: { header_image_urls: [A, B], video_url: WATCH_URL },
      editConfig: undefined,
    });

    const tiles = screen.getAllByRole('listitem');
    expect(tiles).toHaveLength(3);
    expect(tiles[2]).toContainElement(videoImage());
    expect(videoImage().getAttribute('src')).toBe(THUMBNAIL);
    expect(tiles[2]).toHaveTextContent('Video');
    expect(tiles[2].querySelector('[aria-label*="youtube.com/watch"]')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('shows the video tile even when there are no photos', async () => {
    await renderCover({
      isEditing: false,
      savedConfig: { video_url: WATCH_URL },
      editConfig: undefined,
    });

    expect(videoImage()).toBeInTheDocument();
  });

  it('does not show a tile for a saved value that does not parse', async () => {
    await renderCover({
      isEditing: false,
      savedConfig: { header_image_urls: [A], video_url: 'javascript:alert(1)' },
      editConfig: undefined,
    });

    expect(screen.queryByAltText('Video')).toBeNull();
  });

  it('offers Add video next to Add cover photos and the hint about the gallery', async () => {
    await renderCover();

    expect(screen.getByRole('button', { name: 'Add video' })).toBeEnabled();
    expect(screen.getByText(/last item of the photo gallery at the top/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Video (YouTube link)')).toBeNull();
  });

  it('adds the video to the config, keeping the other keys', async () => {
    const user = userEvent.setup();
    const { onConfigChange } = await renderCover();

    await user.click(screen.getByRole('button', { name: 'Add video' }));
    await user.type(screen.getByLabelText('YouTube link'), 'https://youtu.be/dQw4w9WgXcQ');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(lastUpdate(onConfigChange, { promotion_label: 'Deal' })).toEqual({
      promotion_label: 'Deal',
      video_url: WATCH_URL,
    });
  });

  it('shows the edited video last, with only a remove button, and blocks a second one', async () => {
    await renderCover({ editConfig: { header_image_urls: [A, B], video_url: WATCH_URL } });

    const tiles = screen.getAllByRole('listitem');
    expect(tiles).toHaveLength(3);
    expect(tiles[2]).toContainElement(videoImage());
    expect(within(tiles[2]).getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Add video' })).toBeDisabled();
  });

  it('removes the video key when the tile is deleted', async () => {
    const user = userEvent.setup();
    const { onConfigChange } = await renderCover({
      editConfig: { header_image_urls: [A], video_url: WATCH_URL },
    });

    await user.click(screen.getByRole('button', { name: 'Remove video' }));

    expect(lastUpdate(onConfigChange, { video_url: WATCH_URL, promotion_label: 'Deal' })).toEqual({
      promotion_label: 'Deal',
    });
  });
});

describe('TripCoverPhotosField, editing', () => {
  it('lists the photos of the config being edited, not the saved one', async () => {
    await renderCover({ savedConfig: { header_image_urls: [C] } });

    expect(screen.getAllByRole('img')).toHaveLength(2);
    expect(screen.getByText('2 of 16 photos')).toBeInTheDocument();
  });

  it('uploads the chosen files as cover photos and appends them, keeping the other settings', async () => {
    uploadMock.mockResolvedValue(outcome([NEW]));
    const { onConfigChange, onError } = await renderCover();

    await chooseFiles('Add cover photos', [png()]);

    expect(onError).toHaveBeenCalledWith(null);
    expect(uploadMock).toHaveBeenCalledWith({
      owner: { tripId: TRIP_ID },
      kind: 'cover',
      files: [expect.any(File)],
      slots: 14,
    });
    expect(
      lastUpdate(onConfigChange, { header_image_urls: [A, B], promotion_label: 'Edited' }),
    ).toEqual({
      header_image_urls: [A, B, NEW],
      header_image_url: A,
      promotion_label: 'Edited',
    });
  });

  it('removes a photo and moves the old single field to the next cover', async () => {
    const { onConfigChange } = await renderCover();

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));

    expect(lastUpdate(onConfigChange, { header_image_urls: [A, B], header_image_url: A })).toEqual({
      header_image_urls: [B],
      header_image_url: B,
    });
  });

  it('removes the old single field with the last photo', async () => {
    const { onConfigChange } = await renderCover({
      editConfig: { header_image_urls: [A], header_image_url: A },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));

    const config = lastUpdate(onConfigChange, { header_image_urls: [A], header_image_url: A });
    expect(config).toEqual({ header_image_urls: [] });
  });

  it('tells which photo was removed, and nothing when a photo only moves', async () => {
    const onPhotoRemoved = vi.fn();
    await renderCover({ onPhotoRemoved });

    fireEvent.click(screen.getByRole('button', { name: 'Move photo 2 earlier' }));
    expect(onPhotoRemoved).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));
    expect(onPhotoRemoved).toHaveBeenCalledExactlyOnceWith(B);
  });

  it('reorders the photos', async () => {
    const { onConfigChange } = await renderCover();

    fireEvent.click(screen.getByRole('button', { name: 'Move photo 2 earlier' }));

    expect(lastUpdate(onConfigChange, { header_image_urls: [A, B], header_image_url: A })).toEqual({
      header_image_urls: [B, A],
      header_image_url: B,
    });
  });

  it('blocks the controls while photos upload, then opens them again', async () => {
    let finish: (value: TripPhotoUploadOutcome) => void = () => undefined;
    uploadMock.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderCover();

    await chooseFiles('Add cover photos', [png()]);

    expect(screen.getByRole('status')).toHaveTextContent('Uploading...');
    expect(screen.getByRole('button', { name: 'Remove photo 1' })).toBeDisabled();
    await act(async () => finish(outcome([NEW])));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Remove photo 1' })).toBeEnabled(),
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps the photos that were stored and reports the refusal of the server', async () => {
    uploadMock.mockResolvedValue(
      outcome([NEW], { kind: 'server', message: 'Het bestand is leeg' }),
    );
    const { onConfigChange, onError } = await renderCover();

    await chooseFiles('Add cover photos', [png()]);

    expect(lastUpdate(onConfigChange, { header_image_urls: [A] })).toMatchObject({
      header_image_urls: [A, NEW],
    });
    expect(onError).toHaveBeenLastCalledWith('Het bestand is leeg');
  });

  it.each([
    [{ kind: 'imageType' }, 'Only JPEG, PNG and WebP files are allowed'],
    [{ kind: 'imageTooLarge' }, 'The file is too large. Maximum 5MB allowed'],
    [{ kind: 'server', message: null }, 'Upload failed'],
    [
      { kind: 'tooMany', fit: 3 },
      'The maximum of 16 photos was reached: 3 of the chosen files were added, the rest were skipped.',
    ],
  ] as const)('reports %j in the language of the page', async (problem, message) => {
    uploadMock.mockResolvedValue(outcome([], problem));
    const { onConfigChange, onError } = await renderCover();

    await chooseFiles('Add cover photos', [png()]);

    expect(onError).toHaveBeenLastCalledWith(message);
    expect(onConfigChange).not.toHaveBeenCalled();
  });

  it('uploads nothing without a trip', async () => {
    await renderCover({ owner: undefined });

    await chooseFiles('Add cover photos', [png()]);

    expect(uploadMock).not.toHaveBeenCalled();
  });
});

async function renderGallery(
  props: Partial<React.ComponentProps<typeof TripGalleryPhotosCard>> = {},
) {
  const callbacks = {
    onStartEdit: vi.fn(),
    onCancel: vi.fn(),
    onSave: vi.fn(),
    onConfigChange: vi.fn(),
    onError: vi.fn(),
  };
  render(
    <TripGalleryPhotosCard
      owner={{ tripId: TRIP_ID }}
      isEditing={false}
      canEdit
      isSaving={false}
      savedConfig={{ gallery_image_urls: [A, B, C] }}
      editConfig={undefined}
      {...callbacks}
      {...props}
    />,
    { wrapper: await intlWrapper('en') },
  );
  return callbacks;
}

describe('TripGalleryPhotosCard', () => {
  it('shows the gallery photos under its own title with an edit button', async () => {
    const { onStartEdit } = await renderGallery();

    expect(screen.getByRole('heading', { name: 'Gallery photos' })).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /^Gallery photo \d$/ })).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onStartEdit).toHaveBeenCalledTimes(1);
  });

  it('has no video tile (it sits with the cover photos)', async () => {
    await renderGallery({
      savedConfig: { gallery_image_urls: [A], video_url: 'https://youtu.be/dQw4w9WgXcQ' },
    });

    expect(screen.queryByAltText('Video')).toBeNull();
  });

  it('does not offer Add video while editing', async () => {
    await renderGallery({ isEditing: true, editConfig: { gallery_image_urls: [A] } });

    expect(screen.queryByRole('button', { name: 'Add video' })).toBeNull();
  });

  it('keeps an existing video link when gallery photos change', async () => {
    uploadMock.mockResolvedValue(outcome([NEW]));
    const { onConfigChange } = await renderGallery({
      isEditing: true,
      editConfig: { gallery_image_urls: [A], video_url: 'https://youtu.be/dQw4w9WgXcQ' },
    });

    await chooseFiles('Add gallery photos', [png()]);

    expect(
      lastUpdate(onConfigChange, {
        gallery_image_urls: [A],
        video_url: 'https://youtu.be/dQw4w9WgXcQ',
      }),
    ).toEqual({
      gallery_image_urls: [A, NEW],
      video_url: 'https://youtu.be/dQw4w9WgXcQ',
    });
  });

  it('says there are no gallery photos', async () => {
    await renderGallery({ savedConfig: {} });

    expect(screen.getByText('No gallery photos uploaded')).toBeInTheDocument();
  });

  it('has no edit button for an archived trip', async () => {
    await renderGallery({ canEdit: false });

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('cancels and saves while editing', async () => {
    const { onCancel, onSave } = await renderGallery({
      isEditing: true,
      editConfig: { gallery_image_urls: [A] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('disables saving while the settings are being saved', async () => {
    await renderGallery({ isEditing: true, isSaving: true, editConfig: {} });

    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled();
  });

  it('adds uploaded photos as gallery photos, up to 24, keeping the other settings', async () => {
    uploadMock.mockResolvedValue(outcome([NEW]));
    const { onConfigChange } = await renderGallery({
      isEditing: true,
      editConfig: { gallery_image_urls: [A], header_image_urls: [B], header_image_url: B },
    });

    await chooseFiles('Add gallery photos', [png()]);

    expect(uploadMock).toHaveBeenCalledWith({
      owner: { tripId: TRIP_ID },
      kind: 'gallery',
      files: [expect.any(File)],
      slots: 23,
    });
    expect(
      lastUpdate(onConfigChange, {
        gallery_image_urls: [A],
        header_image_urls: [B],
        header_image_url: B,
        promotion_label: 'Deal',
      }),
    ).toEqual({
      gallery_image_urls: [A, NEW],
      header_image_urls: [B],
      header_image_url: B,
      promotion_label: 'Deal',
    });
  });

  it('tells which gallery photo was removed', async () => {
    const onPhotoRemoved = vi.fn();
    await renderGallery({
      isEditing: true,
      editConfig: { gallery_image_urls: [A, B, C] },
      onPhotoRemoved,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 3' }));

    expect(onPhotoRemoved).toHaveBeenCalledExactlyOnceWith(C);
  });

  it('removes and reorders gallery photos without a main photo', async () => {
    const { onConfigChange } = await renderGallery({
      isEditing: true,
      editConfig: { gallery_image_urls: [A, B, C] },
    });

    expect(screen.queryByText('Main')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));
    expect(lastUpdate(onConfigChange, { gallery_image_urls: [A, B, C] })).toEqual({
      gallery_image_urls: [A, C],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Move photo 3 earlier' }));
    expect(lastUpdate(onConfigChange, { gallery_image_urls: [A, B, C] })).toEqual({
      gallery_image_urls: [A, C, B],
    });
  });
});
