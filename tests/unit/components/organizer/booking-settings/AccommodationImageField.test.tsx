import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STANDARD_ACCOMMODATION_IMAGE_URL } from '@/lib/booking-settings/accommodation-image';
import AccommodationImageField from '@/components/organizer/booking-settings/AccommodationImageField';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #787: one accommodation image (of an accommodation, or the organisation's
// default) with the trip cover photo's editor: upload, remove (and so replace).
// Without an own image the default shows, labelled as the default.

const uploadMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/booking-settings/accommodation-image', async (importActual) => ({
  ...(await importActual<Record<string, unknown>>()),
  uploadAccommodationImage: uploadMock,
}));

const OWN = 'https://cdn.test/own.jpg';
const ORG_DEFAULT = 'https://cdn.test/default.jpg';
const NEW = 'https://cdn.test/new.jpg';
const INPUT_ID = 'accommodation-image-0';

type Props = React.ComponentProps<typeof AccommodationImageField>;

async function renderField(props: Partial<Props> = {}, locale: EnabledLocale = 'en') {
  const onChange = vi.fn();
  const onError = vi.fn();
  render(
    <AccommodationImageField
      ownUrl={null}
      defaultUrl={null}
      isEditing
      owner={{ tripId: 'trip-1' }}
      inputId={INPUT_ID}
      onChange={onChange}
      onError={onError}
      {...props}
    />,
    { wrapper: await intlWrapper(locale) },
  );
  return { onChange, onError };
}

async function chooseFile(file: File) {
  const input = document.getElementById(INPUT_ID) as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
}

function imageSources(): string[] {
  return screen.getAllByRole('img').map((image) => image.getAttribute('src') ?? '');
}

beforeEach(() => {
  uploadMock.mockReset();
});

describe('AccommodationImageField, viewing', () => {
  it('shows the own image without a default label', async () => {
    await renderField({ isEditing: false, ownUrl: OWN, defaultUrl: ORG_DEFAULT });

    expect(imageSources().some((src) => src.includes(encodeURIComponent(OWN)))).toBe(true);
    expect(screen.queryByText('Default image from the booking settings')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows the organisation default, labelled, when there is no own image', async () => {
    await renderField({ isEditing: false, defaultUrl: ORG_DEFAULT });

    expect(screen.getByText('Default image from the booking settings')).toBeInTheDocument();
    expect(imageSources().some((src) => src.includes(encodeURIComponent(ORG_DEFAULT)))).toBe(true);
  });

  it('shows the standard image, labelled, without own image and default', async () => {
    await renderField({ isEditing: false });

    expect(screen.getByText('Rihlaah default image')).toBeInTheDocument();
    expect(
      imageSources().some((src) =>
        src.includes(encodeURIComponent(STANDARD_ACCOMMODATION_IMAGE_URL)),
      ),
    ).toBe(true);
  });

  it('labels the default in Dutch', async () => {
    await renderField({ isEditing: false, defaultUrl: ORG_DEFAULT }, 'nl');
    expect(screen.getByText('Standaardafbeelding uit de boekingsinstellingen')).toBeInTheDocument();
  });
});

describe('AccommodationImageField, editing', () => {
  it('uploads a chosen image and hands over its URL', async () => {
    uploadMock.mockResolvedValue({ url: NEW, problem: null });
    const { onChange } = await renderField();

    await chooseFile(new File(['x'], 'hotel.png', { type: 'image/png' }));

    expect(uploadMock).toHaveBeenCalledWith({
      owner: { tripId: 'trip-1' },
      file: expect.any(File),
    });
    expect(onChange).toHaveBeenCalledWith(NEW);
  });

  it('removes the own image so the default returns', async () => {
    const { onChange } = await renderField({ ownUrl: OWN, defaultUrl: ORG_DEFAULT });

    await userEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('blocks a second upload while an own image is set (remove first to replace)', async () => {
    await renderField({ ownUrl: OWN });

    expect(document.getElementById(INPUT_ID)).toBeDisabled();
  });

  it('reports a refused type with a clear message and keeps the image', async () => {
    uploadMock.mockResolvedValue({ url: null, problem: { kind: 'imageType' } });
    const { onChange, onError } = await renderField();

    await chooseFile(new File(['x'], 'a.svg', { type: 'image/svg+xml' }));

    expect(onChange).not.toHaveBeenCalled();
    expect(onError).toHaveBeenLastCalledWith('Only JPEG, PNG and WebP files are allowed');
  });

  it('reports a too large file with a clear message', async () => {
    uploadMock.mockResolvedValue({ url: null, problem: { kind: 'imageTooLarge' } });
    const { onError } = await renderField({}, 'ar');

    await chooseFile(new File(['x'], 'a.png', { type: 'image/png' }));

    expect(onError).toHaveBeenLastCalledWith(expect.stringMatching(/5/));
  });
});
