import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PassportPhotoFormValues } from '@/app/booking/complete-profile/PassportPhotoSection';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const loadSource = vi.fn();
const encode = vi.fn();

vi.mock('@/lib/passport-photo/load-passport-photo-source', () => ({
  loadPassportPhotoSource: (file: File) => loadSource(file),
}));

vi.mock('@/lib/passport-photo/encode-passport-photo', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  encodePassportPhoto: (input: unknown) => encode(input),
}));

const { default: PassportPhotoSection } =
  await import('@/app/booking/complete-profile/PassportPhotoSection');

const SETTINGS = {
  primaryColor: '#000',
  buttonColor: '#000',
  backgroundColor: '#fff',
  headerBackgroundColor: '#000',
  logoUrl: null,
  secondaryColor: '#fff',
};

const EMPTY: PassportPhotoFormValues = {
  passportPhotoFile: null,
  passportPhotoUrl: null,
  passportPhotoUploading: false,
  passportPhotoMissing: false,
};

function renderSection(onChange = vi.fn()) {
  render(
    <PassportPhotoSection
      pilgrimId="p1"
      pilgrimName="Amina Booker"
      values={EMPTY}
      settings={SETTINGS}
      onChange={onChange}
    />,
    { wrapper },
  );
  return onChange;
}

async function pickFile(name: string, type: string) {
  const input = document.getElementById('passport-photo-upload-p1') as HTMLInputElement;
  await userEvent.upload(input, new File(['x'], name, { type }));
}

beforeEach(() => {
  loadSource.mockReset();
  encode.mockReset();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

describe('PassportPhotoSection', () => {
  it('refuses a too small photo with the minimum size', async () => {
    loadSource.mockResolvedValue({
      source: null,
      error: 'Deze foto is te klein. Kies een foto van minimaal 400 x 400 pixels.',
    });
    const onChange = renderSection();

    await pickFile('klein.jpg', 'image/jpeg');

    expect(await screen.findByRole('alert')).toHaveTextContent('minimaal 400 x 400 pixels');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('crops, previews the 200 x 200 result and hands over only the cropped JPEG', async () => {
    const image = {} as HTMLImageElement;
    loadSource.mockResolvedValue({
      source: { image, dimensions: { width: 800, height: 600 }, objectUrl: 'blob:source' },
      error: null,
    });
    encode.mockResolvedValue(new Blob([new Uint8Array(30 * 1024)], { type: 'image/jpeg' }));
    const onChange = renderSection();

    await pickFile('foto.heic', 'image/heic');
    expect(await screen.findByRole('group', { name: 'Pasfoto bijsnijden' })).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Zoom' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Bijsnijden' }));
    expect(encode).toHaveBeenCalledWith({ source: image, rect: { x: 100, y: 0, side: 600 } });
    expect(await screen.findByTestId('passport-photo-result')).toHaveTextContent(
      '200 x 200 pixels, JPEG, 30 KB',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Deze foto gebruiken' }));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    const [field, file] = onChange.mock.calls[0] as [string, File];
    expect(field).toBe('passportPhotoFile');
    expect(file.type).toBe('image/jpeg');
    expect(file.size).toBe(30 * 1024);
  });

  it('asks for another photo when the crop does not fit 100 KB', async () => {
    loadSource.mockResolvedValue({
      source: { image: {}, dimensions: { width: 800, height: 800 }, objectUrl: 'blob:source' },
      error: null,
    });
    encode.mockRejectedValue(new Error('too_large'));
    renderSection();

    await pickFile('foto.png', 'image/png');
    await userEvent.click(await screen.findByRole('button', { name: 'Bijsnijden' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Kies een andere foto');
  });
});
