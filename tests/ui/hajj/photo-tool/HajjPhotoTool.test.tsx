import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjPhotoTool from '@/components/hajj/photo-tool/HajjPhotoTool';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type * as DownloadFileModule from '@/lib/hajj-photo/download-file';

// Card #683: "Deze foto gebruiken" saves the file on the device and hands it to the caller (public
// page, round 3). The organiser dashboard switches only the saving off; the default stays as it was.

const mocks = vi.hoisted(() => ({ downloadFile: vi.fn() }));

vi.mock('@/lib/hajj-photo/download-file', async (importOriginal) => ({
  ...(await importOriginal<typeof DownloadFileModule>()),
  downloadFile: mocks.downloadFile,
}));

vi.mock('@/hooks/hajj-photo/useNusukPhotoFlow', () => ({
  useNusukPhotoFlow: () => ({
    step: 'review',
    result: {
      file: new File(['png'], 'crop.png', { type: 'image/png' }),
      width: 480,
      height: 640,
      previewUrl: 'blob:preview',
      backgroundWarning: null,
    },
    error: null,
    isBusy: false,
    choose: vi.fn(),
    rotate: vi.fn(),
    finish: vi.fn(),
    backToCrop: vi.fn(),
    startOver: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

async function pressUse() {
  await userEvent.click(screen.getByRole('button', { name: 'Deze foto gebruiken' }));
}

describe('HajjPhotoTool "Deze foto gebruiken"', () => {
  it('saves the file on the device and hands it over by default (public page)', async () => {
    const onReady = vi.fn();
    render(<HajjPhotoTool kind="pasfoto" onReady={onReady} />, {
      wrapper: await intlWrapper('nl'),
    });

    await pressUse();

    expect(mocks.downloadFile).toHaveBeenCalledTimes(1);
    expect(mocks.downloadFile.mock.calls[0][1]).toBe('nusuk-pasfoto.png');
    expect(onReady).toHaveBeenCalledTimes(1);
    expect((onReady.mock.calls[0][0] as File).name).toBe('nusuk-pasfoto.png');
  });

  it('hands the file over before it saves it on the device (iOS cancels fetches on download)', async () => {
    const calls: string[] = [];
    const onReady = vi.fn(async () => {
      await Promise.resolve();
      calls.push('onReady');
    });
    mocks.downloadFile.mockImplementation(() => calls.push('download'));
    render(<HajjPhotoTool kind="pasfoto" onReady={onReady} />, {
      wrapper: await intlWrapper('nl'),
    });

    await pressUse();

    expect(calls).toEqual(['onReady', 'download']);
  });

  it('still saves the file on the device when the hand-over returns false', async () => {
    const onReady = vi.fn().mockResolvedValue(false);
    render(<HajjPhotoTool kind="pasfoto" onReady={onReady} />, {
      wrapper: await intlWrapper('nl'),
    });

    await pressUse();

    expect(mocks.downloadFile).toHaveBeenCalledTimes(1);
  });

  it('only hands the file over when saving on the device is switched off', async () => {
    const onReady = vi.fn();
    render(<HajjPhotoTool kind="pasfoto" onReady={onReady} downloadOnUse={false} />, {
      wrapper: await intlWrapper('nl'),
    });

    await pressUse();

    expect(mocks.downloadFile).not.toHaveBeenCalled();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('keeps "Opslaan op mijn apparaat" hidden when the caller asks for that', async () => {
    render(<HajjPhotoTool kind="pasfoto" onReady={vi.fn()} showDownload={false} />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(
      screen.queryByRole('link', { name: 'Opslaan op mijn apparaat' }),
    ).not.toBeInTheDocument();
  });
});
