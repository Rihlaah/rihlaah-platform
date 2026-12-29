import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import TripPhotoListEditor from '@/components/organizer/booking-settings/TripPhotoListEditor';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #757: the list of photos of a trip (cover or gallery): shown, or edited
// with several files at once, remove and reorder, and a limit.

const URLS = ['https://cdn.test/a.jpg', 'https://cdn.test/b.jpg', 'https://cdn.test/c.jpg'];

function handlers() {
  return { onAddFiles: vi.fn(), onRemove: vi.fn(), onMove: vi.fn() };
}

async function renderEditor(
  props: Partial<React.ComponentProps<typeof TripPhotoListEditor>> = {},
  locale: EnabledLocale = 'en',
) {
  const callbacks = handlers();
  render(
    <TripPhotoListEditor
      urls={URLS}
      max={5}
      isEditing
      busy={false}
      inputId="photos"
      altText="Cover photo"
      addLabel="Add cover photos"
      hint="Up to 5 photos."
      markFirstAsMain
      {...callbacks}
      {...props}
    />,
    { wrapper: await intlWrapper(locale) },
  );
  return callbacks;
}

describe('viewing', () => {
  it('shows the photos in order without any control', async () => {
    await renderEditor({ isEditing: false });

    const images = screen.getAllByRole('img');
    expect(images.map((image) => image.getAttribute('alt'))).toEqual([
      'Cover photo 1',
      'Cover photo 2',
      'Cover photo 3',
    ]);
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it('shows the empty text when there is no photo', async () => {
    await renderEditor({ isEditing: false, urls: [], emptyText: 'No cover photo uploaded' });

    expect(screen.getByText('No cover photo uploaded')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('editing', () => {
  it('marks the first photo as the main one', async () => {
    await renderEditor();

    expect(screen.getAllByText('Main')).toHaveLength(1);
    expect(within(screen.getAllByRole('listitem')[0]).getByText('Main')).toBeInTheDocument();
  });

  it('marks no photo as the main one for a gallery', async () => {
    await renderEditor({ markFirstAsMain: false });

    expect(screen.queryByText('Main')).toBeNull();
  });

  it('removes the photo of the button that was pressed', async () => {
    const { onRemove } = await renderEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo 2' }));

    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('moves a photo earlier or later', async () => {
    const { onMove } = await renderEditor();

    fireEvent.click(screen.getByRole('button', { name: 'Move photo 2 earlier' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move photo 2 later' }));

    expect(onMove).toHaveBeenNthCalledWith(1, 1, -1);
    expect(onMove).toHaveBeenNthCalledWith(2, 1, 1);
  });

  it('cannot move the first photo earlier or the last one later', async () => {
    await renderEditor();

    expect(screen.getByRole('button', { name: 'Move photo 1 earlier' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move photo 3 later' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move photo 1 later' })).toBeEnabled();
  });

  it('hands the chosen files over, several at once, and lets the same file be chosen again', async () => {
    const { onAddFiles } = await renderEditor();
    const input = screen.getByLabelText('Add cover photos') as HTMLInputElement;
    const files = [
      new File(['1'], '1.png', { type: 'image/png' }),
      new File(['2'], '2.jpg', { type: 'image/jpeg' }),
    ];

    expect(input.multiple).toBe(true);
    expect(input.accept).toBe('image/jpeg,image/jpg,image/png,image/webp');
    fireEvent.change(input, { target: { files } });

    expect(onAddFiles).toHaveBeenCalledWith(files);
    expect(input.value).toBe('');
  });

  it('shows the hint and how many photos there are of the maximum', async () => {
    await renderEditor();

    expect(screen.getByText('Up to 5 photos.')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 photos')).toBeInTheDocument();
  });

  it('stops adding at the maximum and says so', async () => {
    await renderEditor({ max: 3 });

    expect(screen.getByLabelText('Add cover photos')).toBeDisabled();
    expect(screen.getByText('The maximum of 3 photos has been reached.')).toBeInTheDocument();
  });

  it('blocks every control while photos are uploading', async () => {
    await renderEditor({ busy: true });

    expect(screen.getByText('Uploading...')).toBeInTheDocument();
    expect(screen.getByLabelText('Add cover photos')).toBeDisabled();
    for (const button of screen.getAllByRole('button')) {
      expect(button).toBeDisabled();
    }
  });

  it('shows the empty text with the add control when there is no photo', async () => {
    await renderEditor({ urls: [], emptyText: 'No gallery photos uploaded' });

    expect(screen.getByText('No gallery photos uploaded')).toBeInTheDocument();
    expect(screen.getByLabelText('Add cover photos')).toBeEnabled();
  });
});

describe('languages', () => {
  it('writes the controls in Dutch', async () => {
    await renderEditor({ altText: 'Omslagfoto' }, 'nl');

    expect(screen.getByRole('button', { name: 'Foto 2 eerder zetten' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Foto 2 verwijderen' })).toBeInTheDocument();
    expect(screen.getByText('Hoofdfoto')).toBeInTheDocument();
    expect(screen.getByText("3 van 5 foto's")).toBeInTheDocument();
  });

  it('writes the controls in Arabic', async () => {
    await renderEditor({ altText: 'صورة الغلاف' }, 'ar');

    expect(screen.getByRole('button', { name: 'حذف الصورة 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'نقل الصورة 2 إلى الأمام' })).toBeInTheDocument();
    expect(screen.getByText('الرئيسية')).toBeInTheDocument();
  });
});
